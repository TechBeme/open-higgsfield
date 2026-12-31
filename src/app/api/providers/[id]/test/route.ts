import { NextResponse } from "next/server";
import { getProviderConnection, markProviderConnectionHealth } from "@/server/config/provider-store";
import { applyWorkspaceHeaders, guardWorkspaceRequest } from "@/server/security/workspace-access";
import { providerConfigFailure } from "@/server/http/provider-config";
import { assertEmptyBody, RequestLimitError } from "@/server/http/request-limits";
import { testRunwareConnection } from "@/server/providers/runware-client";
import { testPixelRouterConnection } from "@/server/providers/pixelrouter";
import { AIAPI_NETWORK_BASE_URL } from "@/server/providers/aiapi-network";
import type { ProviderId } from "@/providers/types";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const denial = guardWorkspaceRequest(request);
    if (denial) return denial;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
    try {
        await assertEmptyBody(request);
        const { id } = await context.params;
        const connection = await getProviderConnection(id);
        signal.throwIfAborted();
        if (!connection?.secret) return applyWorkspaceHeaders(NextResponse.json({ status: "unconfigured", error: "ERR_PROVIDER_CONNECTION_NOT_CONFIGURED" }, { status: 400 }));
        if (connection.providerId === "runware" || connection.providerId === "pixelrouter") {
            const verify = connection.providerId === "runware" ? testRunwareConnection : testPixelRouterConnection;
            try {
                await verify(connection, signal);
                signal.throwIfAborted();
                await markProviderConnectionHealth(id, "healthy").catch(() => undefined);
                return applyWorkspaceHeaders(NextResponse.json({ status: "healthy" }));
            } catch (error) {
                signal.throwIfAborted();
                await markProviderConnectionHealth(id, "unhealthy").catch(() => undefined);
                throw error;
            }
        }
        const modelListUrls: Partial<Record<ProviderId, string>> = {
            "vercel-ai-gateway": "https://ai-gateway.vercel.sh/v1/models",
            "google-ai-studio": "https://generativelanguage.googleapis.com/v1beta/models",
            "aiapi-network": `${AIAPI_NETWORK_BASE_URL}/models`,
        };
        const modelListUrl = modelListUrls[connection.providerId];
        if (modelListUrl) {
            const headers: Record<string, string> = { Accept: "application/json", ...(connection.providerId === "google-ai-studio" ? { "x-goog-api-key": connection.secret } : { Authorization: `Bearer ${connection.secret}` }) };
            const response = await fetch(modelListUrl, { headers, signal, cache: "no-store" });
            // Health only needs the status; release the unused model-list stream.
            await response.body?.cancel().catch(() => undefined);
            signal.throwIfAborted();
            const status = response.ok ? "healthy" : "unhealthy";
            await markProviderConnectionHealth(id, status).catch(() => undefined);
            return applyWorkspaceHeaders(NextResponse.json({ status, status_code: response.status }, { status: response.ok ? 200 : 502 }));
        }
        return applyWorkspaceHeaders(NextResponse.json({ status: "configured", message: "No non-billable model-list health endpoint is defined for this provider." }));
    } catch (error) { return providerConfigFailure(signal.aborted ? new RequestLimitError("ERR_REQUEST_CANCELLED", 408) : error, "ERR_PROVIDER_HEALTH_FAILED", 502); }
}
