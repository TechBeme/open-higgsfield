import "server-only";

import { parseModelFields, validateModelMedia, validateModelParams } from "@/models/parameter-schema";
import type { GenerationProvider, ProviderConnectionContext, ProviderGenerationRequest, ProviderPollResult, ProviderSubmission } from "@/providers/types";
import { getAiApiNetworkCapability } from "@/server/catalog/aiapi-network";
import { mediaByteLimit, readBoundedResponse } from "@/server/media/transfer";
import { createProviderTransport, invalidProviderResponse, providerHttpError, providerObject, ProviderRequestError } from "./request-error";

export const AIAPI_NETWORK_BASE_URL = "https://api.aiapi.network/v1";
const base64 = /^[A-Za-z0-9+/]+={0,2}$/;

function apiKey(connection?: ProviderConnectionContext): string {
    if (connection && connection.providerId !== "aiapi-network") throw new ProviderRequestError("ERR_PROVIDER_CONNECTION_PROVIDER_MISMATCH");
    const key = (connection ? connection.secret : process.env.AIAPI_NETWORK_API_KEY)?.trim();
    if (!key) throw new ProviderRequestError("ERR_PROVIDER_CONNECTION_NOT_CONFIGURED");
    return key;
}

function buildBody(request: ProviderGenerationRequest) {
    const { mediaType, providerModelId, params, media } = request;
    const caps = mediaType === "image" ? getAiApiNetworkCapability(providerModelId) : undefined;
    if (!caps) throw new ProviderRequestError("ERR_AIAPI_NETWORK_MODEL");
    if (parseModelFields(caps, params.field_values ?? {}).errors.length || validateModelParams(caps, params).length
        || validateModelMedia(caps, media).length || Object.values(media.slots ?? {}).some(urls => urls.length)
        || Object.values(media.images ?? {}).some(Boolean)) {
        throw new ProviderRequestError("ERR_AIAPI_NETWORK_PARAMETER");
    }
    return {
        model: providerModelId, prompt: params.prompt.trim(), n: 1, response_format: "b64_json",
        ...(caps.aspect_ratio && params.aspect_ratio && { aspect_ratio: params.aspect_ratio }),
        ...(caps.resolution_variant && params.resolution && { resolution: params.resolution }),
    };
}

/** Images arrive inside the answer, so there is no upstream job to poll. */
export class AiApiNetworkProvider implements GenerationProvider {
    readonly id = "aiapi-network" as const;

    async submit(request: ProviderGenerationRequest): Promise<ProviderSubmission> {
        const body = buildBody(request);
        const key = apiKey(request.connection);
        const transport = createProviderTransport("AIAPI_NETWORK", "submit", request.signal);
        try {
            const response = await transport.fetch(AIAPI_NETWORK_BASE_URL + "/images/generations", {
                method: "POST", cache: "no-store",
                headers: { Authorization: "Bearer " + key, Accept: "application/json", "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            if (response.status === 400 || response.status === 403) {
                // Keep only the stable machine code. Error text may include user input.
                let code: unknown;
                try {
                    const bytes = await readBoundedResponse(response, { signal: transport.signal, maxBytes: 16 * 1024 });
                    code = (JSON.parse(bytes.toString("utf8")) as { error?: { code?: unknown } } | null)?.error?.code;
                } catch { code = undefined; }
                if (code === "moderation_blocked") throw new ProviderRequestError("ERR_AIAPI_NETWORK_CONTENT_POLICY");
                if (response.status === 400) throw new ProviderRequestError("ERR_AIAPI_NETWORK_PARAMETER");
                throw providerHttpError("AIAPI_NETWORK", "submit", 403, response.headers.get("retry-after"));
            }
            if (!response.ok) {
                await response.body?.cancel().catch(() => undefined);
                throw providerHttpError("AIAPI_NETWORK", "submit", response.status, response.headers.get("retry-after"));
            }
            const bytes = await readBoundedResponse(response, { signal: transport.signal, maxBytes: Math.ceil(mediaByteLimit("image/") * 4 / 3) + 64 * 1024 });
            transport.assertActive();
            const { data } = providerObject(JSON.parse(bytes.toString("utf8")), "AIAPI_NETWORK", "submit");
            const image = Array.isArray(data) && data.length === 1 ? data[0]?.b64_json : undefined;
            if (typeof image !== "string" || !base64.test(image)) throw invalidProviderResponse("AIAPI_NETWORK", "submit");
            return { status: "COMPLETED", assets: [{ data: Buffer.from(image, "base64") }] };
        } catch (error) { throw transport.classify(error); }
    }

    async poll(): Promise<ProviderPollResult> {
        throw new ProviderRequestError("ERR_AIAPI_NETWORK_OPERATION");
    }
}
