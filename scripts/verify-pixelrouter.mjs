import assert from "node:assert/strict";
import test from "node:test";
import { createModuleLoader } from "./test-module-loader.mjs";

const root = "https://pixelrouter.ai/v1";
const id = "live_32104a9a-0e14-4ed2-939f-536fc351e9cd";
const key = "pr_live_" + "a".repeat(64);
const model = "alibaba/wan-3-0-video";
const selected = { model, sandbox: false, type: "video", cost_usd: 0.32 };
const pending = { ...selected, id, status: "pending" };
const output = "https://media.example.org/video.mp4";
const frame = "https://media.example.org/frame.png";
const plain = value => JSON.parse(JSON.stringify(value));

function fixture(...replies) {
    const calls = [];
    const fetch = async (url, init) => {
        calls.push({ url, ...init, body: init.body && JSON.parse(init.body) });
        const reply = replies.shift();
        if (reply instanceof Error) throw reply;
        return reply instanceof Response ? reply : Response.json(reply);
    };
    const { load } = createModuleLoader({ globals: { fetch } });
    const { PixelRouterProvider } = load("src/server/providers/pixelrouter.ts");
    const { getPixelRouterCapability } = load("src/server/catalog/pixelrouter.ts");
    const provider = new PixelRouterProvider();
    function request(providerModelId = "auto", mediaType = "video") {
        const capabilities = getPixelRouterCapability(providerModelId, mediaType);
        return {
            mediaType, providerModelId, modelId: capabilities.id, capabilities,
            params: { model_id: capabilities.id, prompt: "A ceramic vase" }, media: {},
            connection: { providerId: "pixelrouter", id: "test", secret: key, metadata: {} }, clientTaskId: "stable-task",
        };
    }
    return { calls, provider, request };
}

test("Auto pins the quote, caps fallback and saves only a recoverable operation", async () => {
    const { provider, calls, request } = fixture({ ...selected, fallback_cost_usd: 0.4 }, pending,
        { ...pending, status: "unknown" }, { ...pending, status: "completed", cost_usd: 0.4, output });
    const req = request();
    req.params = { ...req.params, resolution: "720p", duration: "8", field_values: { max_cost: 0.5, auto_fallback: true } };
    req.media = { slots: { first_frame: [frame], last_frame: [frame] } };
    const job = await provider.submit(req);
    assert.equal(job.status, "IN_PROGRESS");
    assert.equal(job.providerTaskId, id);
    assert.deepEqual(plain(job.operation), { version: 1, type: "video", model, id, maxCost: 0.4 });
    assert.deepEqual(calls[0].body, { type: "video", model: "auto", prompt: req.params.prompt, duration: 8,
        first_frame: frame, last_frame: frame, resolution: "720p", max_cost: 0.5, auto_fallback: true });
    assert.deepEqual(calls[1].body, { ...calls[0].body, model, max_cost: 0.4 });
    assert.equal(calls[1].headers["Idempotency-Key"], "stable-task");
    const poll = { ...req, operation: job.operation };
    assert.equal((await provider.poll(poll)).status, "IN_PROGRESS");
    assert.deepEqual(plain((await provider.poll(poll)).assets), [{ url: output }]);
    assert.deepEqual(calls.map(c => c.url), [root + "/quotes", root + "/generations", ...Array(2).fill(root + "/generations/" + id)]);
    assert.deepEqual(calls.map(c => c.method), ["POST", "POST", "GET", "GET"]);
    assert(calls.every(c => c.redirect === "error" && c.headers.Authorization === "Bearer " + key));
});

test("An immediate image delivery preserves ordered references and never enables fallback by default", async () => {
    const image = { ...selected, model: "bytedance/seedream-5-5", type: "image", cost_usd: 0.04 };
    const url = "https://media.example.org/vase.png";
    const { provider, calls, request } = fixture(image, { ...image, id, status: "completed", output: url });
    const req = request(image.model, "image");
    req.params = { ...req.params, aspect_ratio: "1:1", resolution: "2k" };
    req.media = { slots: { reference_images: [frame, url] } };
    const result = await provider.submit(req);
    assert.equal(result.status, "COMPLETED");
    assert.equal(result.assets[0].url, url);
    assert.deepEqual(calls[1].body, { model: image.model, type: "image", prompt: req.params.prompt,
        aspect_ratio: "1:1", resolution: "2k", reference_images: [frame, url], max_cost: 0.04 });
});

test("A declined quote explains the cap or settings without echoing the upstream message", async () => {
    for (const [code, expected] of [["max_cost_exceeded", "ERR_PIXELROUTER_BUDGET"], ["invalid_request", "ERR_PIXELROUTER_PARAMETER"]]) {
        const f = fixture(Response.json({ code, error: key }, { status: 422 }));
        await assert.rejects(f.provider.submit(f.request()), e => e.code === expected && !e.message.includes(key));
        assert.deepEqual(f.calls.map(c => c.url), [root + "/quotes"]);
    }
});

test("Invalid inputs stop before quoting, mismatched or over-budget quotes stop before spending", async () => {
    for (const overrides of [
        { connection: { providerId: "pixelrouter", secret: "pr_test_abc" } },
        { connection: { providerId: "runware", secret: key } },
        { providerModelId: "unlisted" }, { media: { slots: { first_frame: ["http://localhost/image.jpg"] } } },
        { media: { slots: { last_frame: [frame] } } }, { params: { prompt: "vase", field_values: { max_cost: -1 } } },
    ]) {
        const f = fixture();
        await assert.rejects(f.provider.submit({ ...f.request(), ...overrides }), /^ProviderRequestError: ERR_/);
        assert.equal(f.calls.length, 0);
    }
    for (const changes of [{ model: "other/model" }, { type: "image" }, { sandbox: true }, { cost_usd: 3 }, { cost_usd: null }]) {
        const f = fixture({ ...selected, ...changes });
        await assert.rejects(f.provider.submit(f.request(model)), e => !e.submissionUncertain);
        assert.equal(f.calls.length, 1);
    }
});

test("Lost acknowledgements never resubmit, and only receipt reads retry", async () => {
    for (const reply of [new Error(key), { ...pending, id: "bad" }, new Response(key, { status: 503 })]) {
        const f = fixture(selected, reply);
        await assert.rejects(f.provider.submit(f.request()), e => e.submissionUncertain && !e.retryable && !e.message.includes(key));
        assert.equal(f.calls.length, 2);
    }
    const f = fixture(selected, pending, new Response(key, { status: 429, headers: { "Retry-After": "11" } }),
        { ...pending, id: id.replace("3210", "0000") }, { ...pending, status: "failed", error: key });
    const req = f.request();
    const { operation } = await f.provider.submit(req);
    await assert.rejects(f.provider.poll({ ...req, operation: { ...operation, id: "../balance" } }), { code: "ERR_PIXELROUTER_OPERATION" });
    await assert.rejects(f.provider.poll({ ...req, operation }), e => e.retryable && e.retryAfterMs === 11000);
    await assert.rejects(f.provider.poll({ ...req, operation }), { code: "ERR_PIXELROUTER_RESPONSE" });
    assert.deepEqual(plain(await f.provider.poll({ ...req, operation })), { status: "FAILED", error: "ERR_PIXELROUTER_GENERATION" });
    assert.equal(f.calls.filter(c => c.url === root + "/generations").length, 1);
});
