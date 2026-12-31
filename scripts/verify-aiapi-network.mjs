import assert from "node:assert/strict";
import test from "node:test";
import { createModuleLoader } from "./test-module-loader.mjs";

const url = "https://api.aiapi.network/v1/images/generations";
const secret = "synthetic-key";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const success = () => Response.json({ created: 0, data: [{ b64_json: png.toString("base64") }] });

function fixture(reply = success, env = {}) {
    const calls = [];
    const fetch = async (target, init) => {
        calls.push({ url: target, ...init, body: init.body && JSON.parse(init.body) });
        return reply();
    };
    const { load } = createModuleLoader({ globals: { fetch }, env });
    const { AiApiNetworkProvider } = load("src/server/providers/aiapi-network.ts");
    const { getAiApiNetworkCapability } = load("src/server/catalog/aiapi-network.ts");
    const provider = new AiApiNetworkProvider();
    const request = (providerModelId = "z-image-turbo", params = {}) => {
        const capabilities = getAiApiNetworkCapability(providerModelId) ?? getAiApiNetworkCapability("z-image-turbo");
        return {
            mediaType: "image", providerModelId, modelId: capabilities.id, capabilities,
            params: { model_id: capabilities.id, prompt: " A ceramic vase ", ...params }, media: {},
            connection: { providerId: "aiapi-network", id: "test", secret, metadata: {} }, clientTaskId: "stable-task",
        };
    };
    return { calls, provider, request };
}

test("AI API sends only supported settings and returns the inline image", async () => {
    const { provider, calls, request } = fixture();
    const result = await provider.submit(request("nano-banana-pro", { aspect_ratio: "16:9", resolution: "2K" }));
    assert.equal(result.status, "COMPLETED");
    assert.deepEqual(Buffer.from(result.assets[0].data), png);
    await provider.submit(request("z-image-turbo", { aspect_ratio: "16:9", resolution: "2K" }));
    assert.deepEqual(calls.map(call => call.body), [
        { model: "nano-banana-pro", prompt: "A ceramic vase", n: 1, response_format: "b64_json", aspect_ratio: "16:9", resolution: "2K" },
        { model: "z-image-turbo", prompt: "A ceramic vase", n: 1, response_format: "b64_json" },
    ]);
    assert(calls.every(call => call.url === url && call.method === "POST" && call.redirect === "error"
        && call.headers.Authorization === "Bearer " + secret));
});

test("AI API refuses unsupported models, settings and media before any request", async () => {
    const { provider, calls, request } = fixture();
    await assert.rejects(provider.submit(request("unknown-model")), { code: "ERR_AIAPI_NETWORK_MODEL" });
    await assert.rejects(provider.submit({ ...request(), mediaType: "video" }), { code: "ERR_AIAPI_NETWORK_MODEL" });
    await assert.rejects(provider.submit(request("seedream-v5-5", { resolution: "4K" })), { code: "ERR_AIAPI_NETWORK_PARAMETER" });
    await assert.rejects(provider.submit(request("nano-banana-pro", { aspect_ratio: "7:1" })), { code: "ERR_AIAPI_NETWORK_PARAMETER" });
    await assert.rejects(provider.submit({ ...request(), media: { slots: { reference_images: ["https://media.example.org/a.png"] } } }), { code: "ERR_AIAPI_NETWORK_PARAMETER" });
    await assert.rejects(provider.poll(), { code: "ERR_AIAPI_NETWORK_OPERATION" });
    assert.equal(calls.length, 0);
});

test("AI API uses only its own key", async () => {
    const others = { PIXELROUTER_API_KEY: "other-key", AI_GATEWAY_API_KEY: "other-key", OPENAI_API_KEY: "other-key", AI_API_KEY: "other-key" };
    const missing = fixture(success, others);
    for (const connection of [undefined, { providerId: "aiapi-network", id: "test", metadata: {} }]) {
        await assert.rejects(missing.provider.submit({ ...missing.request(), connection }), { code: "ERR_PROVIDER_CONNECTION_NOT_CONFIGURED" });
    }
    await assert.rejects(missing.provider.submit({ ...missing.request(), connection: { providerId: "pixelrouter", id: "test", secret: "other-key", metadata: {} } }),
        { code: "ERR_PROVIDER_CONNECTION_PROVIDER_MISMATCH" });
    assert.equal(missing.calls.length, 0);
    const own = fixture(success, { ...others, AIAPI_NETWORK_API_KEY: secret });
    await own.provider.submit({ ...own.request(), connection: undefined });
    assert.equal(own.calls[0].headers.Authorization, "Bearer " + secret);
});

test("AI API errors keep stable codes and never expose the answer", async () => {
    const failure = (status, code) => () => Response.json({ error: { code, message: "synthetic-sensitive" } }, { status });
    for (const [reply, code, uncertain] of [
        [failure(400, "moderation_blocked"), "ERR_AIAPI_NETWORK_CONTENT_POLICY", false],
        [failure(403, "moderation_blocked"), "ERR_AIAPI_NETWORK_CONTENT_POLICY", false],
        [failure(400, "unsupported_image_resolution"), "ERR_AIAPI_NETWORK_PARAMETER", false],
        [() => new Response("<html>synthetic-sensitive</html>", { status: 400 }), "ERR_AIAPI_NETWORK_PARAMETER", false],
        [failure(401, "invalid_api_key"), "ERR_AIAPI_NETWORK_HTTP_401", false],
        [failure(402, "insufficient_credit"), "ERR_AIAPI_NETWORK_HTTP_402", false],
        [failure(403, "key_paused"), "ERR_AIAPI_NETWORK_HTTP_403", false],
        [failure(429, "rate_limit_exceeded"), "ERR_AIAPI_NETWORK_HTTP_429", false],
        [failure(503, "model_unavailable"), "ERR_AIAPI_NETWORK_HTTP_503", true],
        [() => new Response("<html>synthetic-sensitive</html>"), "ERR_AIAPI_NETWORK_RESPONSE", true],
        [() => Response.json({ data: [] }), "ERR_AIAPI_NETWORK_RESPONSE", true],
        [() => Response.json({ data: [null] }), "ERR_AIAPI_NETWORK_RESPONSE", true],
        [() => Response.json({ data: [{ url: "https://media.example.org/a.png" }] }), "ERR_AIAPI_NETWORK_RESPONSE", true],
        [() => { throw new Error("synthetic-sensitive"); }, "ERR_AIAPI_NETWORK_REQUEST_FAILED", true],
    ]) {
        const { provider, calls, request } = fixture(reply);
        await assert.rejects(provider.submit(request()), error => {
            assert.equal(error.code, code);
            assert.equal(error.submissionUncertain, uncertain, code);
            assert.doesNotMatch(error.message, /synthetic/);
            return true;
        });
        assert.equal(calls.length, 1);
    }
});
