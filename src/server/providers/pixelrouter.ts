import "server-only";

import { randomUUID } from "node:crypto";
import { parseModelFields, validateModelMedia, validateModelParams } from "@/models/parameter-schema";
import type { GenerationProvider, ProviderConnectionContext, ProviderGenerationRequest, ProviderPollRequest, ProviderPollResult, ProviderSubmission } from "@/providers/types";
import { getPixelRouterCapability } from "@/server/catalog/pixelrouter";
import { readBoundedResponse } from "@/server/media/transfer";
import { createProviderTransport, invalidProviderResponse, providerHttpError, providerObject, ProviderRequestError, publicMediaUrl } from "./request-error";
import { getMediaSlot } from "./utils";

const base = "https://pixelrouter.ai/v1";
const receiptId = /^live_[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const idempotencyKeyPattern = /^[!-~]{1,128}$/;
type Data = Record<string, unknown>;
type Operation = { version: 1; id: string; model: string; type: "image" | "video"; maxCost: number };
const cost = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

async function call(request: { connection?: ProviderConnectionContext; signal?: AbortSignal },
    path: string, body?: Data, idempotencyKey?: string): Promise<Data> {
    const { connection, signal } = request;
    if (connection && connection.providerId !== "pixelrouter") throw new ProviderRequestError("ERR_PROVIDER_CONNECTION_PROVIDER_MISMATCH");
    const key = (connection ? connection.secret : process.env.PIXELROUTER_API_KEY)?.trim();
    if (!key || !/^pr_live_[a-f0-9]{64}$/.test(key)) throw new ProviderRequestError("ERR_PIXELROUTER_KEY");
    if (idempotencyKey !== undefined && (typeof idempotencyKey !== "string" || !idempotencyKeyPattern.test(idempotencyKey))) {
        throw new ProviderRequestError("ERR_PIXELROUTER_PARAMETER");
    }
    // A quote is read-only. Only an ambiguous response to the actual paid POST
    // can leave a submission in need of manual recovery.
    const phase = idempotencyKey ? "submit" : "poll";
    const transport = createProviderTransport("PIXELROUTER", phase, signal);
    try {
        const response = await transport.fetch(base + path, {
            method: body ? "POST" : "GET", cache: "no-store",
            headers: {
                Authorization: "Bearer " + key, Accept: "application/json",
                ...(body && { "Content-Type": "application/json" }),
                ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
            },
            body: body && JSON.stringify(body),
        });
        if ((response.status === 422 || response.status === 403) && body) {
            // Keep only the stable machine code. Error text may include user input.
            let code: unknown;
            try {
                const bytes = await readBoundedResponse(response, { signal: transport.signal, maxBytes: 16 * 1024 });
                const data = JSON.parse(bytes.toString("utf8"));
                code = data && typeof data === "object" && !Array.isArray(data) ? (data as Data).code : undefined;
            } catch {
                code = undefined;
            }
            if (code === "content_policy") throw new ProviderRequestError("ERR_PIXELROUTER_CONTENT_POLICY");
            if (response.status === 422) {
                if (code === "max_cost_exceeded") throw new ProviderRequestError("ERR_PIXELROUTER_BUDGET");
                if (code === "unavailable") throw new ProviderRequestError("ERR_PIXELROUTER_UNAVAILABLE");
                throw new ProviderRequestError("ERR_PIXELROUTER_PARAMETER");
            }
            throw providerHttpError("PIXELROUTER", phase, response.status, response.headers.get("retry-after"));
        }
        if (!response.ok) {
            await response.body?.cancel().catch(() => undefined);
            throw providerHttpError("PIXELROUTER", phase, response.status, response.headers.get("retry-after"));
        }
        const bytes = await readBoundedResponse(response, { signal: transport.signal, maxBytes: 256 * 1024 });
        transport.assertActive();
        const result = providerObject(JSON.parse(bytes.toString("utf8")), "PIXELROUTER", phase);
        if (result.sandbox !== false) throw invalidProviderResponse("PIXELROUTER", phase);
        return result;
    } catch (error) { throw transport.classify(error); }
}

export async function testPixelRouterConnection(connection: ProviderConnectionContext, signal?: AbortSignal): Promise<void> {
    const result = await call({ connection, signal }, "/balance");
    if (typeof result.available_usd !== "number" || !Number.isFinite(result.available_usd) || typeof result.frozen !== "boolean")
        throw invalidProviderResponse("PIXELROUTER", "poll");
    if (result.frozen) throw new ProviderRequestError("ERR_PIXELROUTER_ACCOUNT_FROZEN");
}

function input(request: ProviderGenerationRequest) {
    const { mediaType, providerModelId, params, media } = request;
    const caps = getPixelRouterCapability(providerModelId, mediaType);
    if (!caps) throw new ProviderRequestError("ERR_PIXELROUTER_MODEL");
    const { values, errors } = parseModelFields(caps, params.field_values ?? {});
    const max = values.max_cost;
    if (errors.length || !cost(max) || max < 0.01 || max > 100 || validateModelParams(caps, params).length
        || validateModelMedia(caps, media).length || media.video || media.audio || media.elements?.length
        || [...Object.keys(media.slots ?? {}), ...Object.keys(media.images ?? {})].some(key => !caps.media_slots.some(slot => slot.id === key))) {
        throw new ProviderRequestError("ERR_PIXELROUTER_PARAMETER");
    }
    const references: Data = {};
    for (const slot of caps.media_slots) {
        const urls = getMediaSlot(media, slot.id).map(url => publicMediaUrl(url, "ERR_PIXELROUTER_MEDIA_URL", 2048));
        if (urls.length > (slot.max_count ?? 1)) throw new ProviderRequestError("ERR_PIXELROUTER_PARAMETER");
        if (urls.length) references[slot.id] = slot.multiple ? urls : urls[0];
    }
    if (references.last_frame && !references.first_frame) throw new ProviderRequestError("ERR_PIXELROUTER_PARAMETER");
    const body = {
        type: mediaType, model: providerModelId, prompt: params.prompt.trim(),
        ...(mediaType === "video" && { duration: Number(params.duration || "5") }),
        ...(params.aspect_ratio && !references.first_frame && { aspect_ratio: params.aspect_ratio }),
        ...(params.resolution && { resolution: params.resolution }),
        ...references, max_cost: max, ...(values.auto_fallback === true && { auto_fallback: true }),
    };
    return body;
}

function interpret(result: Data, op: Operation, phase: "submit" | "poll") {
    if (result.id !== op.id
        || (result.model != null && result.model !== op.model)
        || (result.type != null && result.type !== op.type)
        || (result.cost_usd != null && (!cost(result.cost_usd) || result.cost_usd > op.maxCost))) {
        throw invalidProviderResponse("PIXELROUTER", phase);
    }
    if (result.status === "failed") return { status: "FAILED" as const, error: "ERR_PIXELROUTER_GENERATION" };
    if (result.status === "unknown") return { status: "IN_PROGRESS" as const, operation: op };
    if (result.model !== op.model || result.type !== op.type || !cost(result.cost_usd)) {
        throw invalidProviderResponse("PIXELROUTER", phase);
    }
    if (result.status === "pending") return { status: "IN_PROGRESS" as const, operation: op };
    if (result.status !== "completed") throw invalidProviderResponse("PIXELROUTER", phase);
    try {
        return { status: "COMPLETED" as const, assets: [{ url: publicMediaUrl(result.output, "ERR_PIXELROUTER_MEDIA_URL") }] };
    } catch { throw invalidProviderResponse("PIXELROUTER", phase); }
}

export class PixelRouterProvider implements GenerationProvider {
    readonly id = "pixelrouter";

    async submit(request: ProviderGenerationRequest): Promise<ProviderSubmission> {
        const body = input(request);
        const idempotencyKey = request.clientTaskId === undefined ? randomUUID() : request.clientTaskId;
        if (typeof idempotencyKey !== "string" || !idempotencyKeyPattern.test(idempotencyKey)) {
            throw new ProviderRequestError("ERR_PIXELROUTER_PARAMETER");
        }
        const quote = await call(request, "/quotes", body);
        const model = quote.model;
        if (typeof model !== "string" || !/^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(model)
            || (body.model !== "auto" && model !== body.model) || quote.type !== body.type || !cost(quote.cost_usd))
            throw new ProviderRequestError("ERR_PIXELROUTER_QUOTE");
        const backup = quote.fallback_cost_usd;
        if (backup != null && (!body.auto_fallback || !cost(backup))) throw new ProviderRequestError("ERR_PIXELROUTER_QUOTE");
        const ceiling = Math.max(quote.cost_usd, typeof backup === "number" ? backup : 0);
        if (ceiling > body.max_cost) throw new ProviderRequestError("ERR_PIXELROUTER_BUDGET");
        // Pin Auto's selection. Generation requires a positive cap even on a zero-cost account.
        const maxCost = ceiling || body.max_cost;
        const result = await call(request, "/generations", { ...body, model, max_cost: maxCost }, idempotencyKey);
        if (typeof result.id !== "string" || !receiptId.test(result.id)) throw invalidProviderResponse("PIXELROUTER", "submit");
        const parsed = interpret(result, { version: 1, id: result.id, model, type: body.type, maxCost }, "submit");
        if (parsed.status === "FAILED") throw new ProviderRequestError(parsed.error);
        return { ...parsed, providerTaskId: result.id };
    }

    async poll(request: ProviderPollRequest): Promise<ProviderPollResult> {
        const op = request.operation as Partial<Operation> | null;
        if (op?.version !== 1 || typeof op.id !== "string" || !receiptId.test(op.id) || op.type !== request.mediaType
            || typeof op.model !== "string" || (request.providerModelId !== "auto" && op.model !== request.providerModelId)
            || !cost(op.maxCost) || !op.maxCost || op.maxCost > 100) throw new ProviderRequestError("ERR_PIXELROUTER_OPERATION");
        const result = await call(request, "/generations/" + op.id);
        return interpret(result, { version: 1, id: op.id, model: op.model, type: op.type, maxCost: op.maxCost }, "poll");
    }
}
