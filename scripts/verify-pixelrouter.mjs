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
        const resolved = typeof reply === "function" ? await reply(url, init) : reply;
        if (resolved instanceof Error) throw resolved;
        return resolved instanceof Response ? resolved : Response.json(resolved);
    };
    const { load } = createModuleLoader({ globals: { fetch } });
    const { PixelRouterProvider, testPixelRouterConnection } = load("src/server/providers/pixelrouter.ts");
    const { getPixelRouterCapability, PIXELROUTER_IMAGE_CAPABILITIES, PIXELROUTER_VIDEO_CAPABILITIES } = load("src/server/catalog/pixelrouter.ts");
    const provider = new PixelRouterProvider();
    function request(providerModelId = "auto", mediaType = "video") {
        const capabilities = getPixelRouterCapability(providerModelId, mediaType);
        return {
            mediaType, providerModelId, modelId: capabilities.id, capabilities,
            params: { model_id: capabilities.id, prompt: "A ceramic vase" }, media: {},
            connection: { providerId: "pixelrouter", id: "test", secret: key, metadata: {} }, clientTaskId: "stable-task",
        };
    }
    return { calls, provider, request, testPixelRouterConnection, getPixelRouterCapability, PIXELROUTER_IMAGE_CAPABILITIES, PIXELROUTER_VIDEO_CAPABILITIES };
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

test("Declined quotes and submissions classify machine codes, policy refusals, 415 and malformed 422 without leaking bodies", async () => {
    for (const [reply, expected] of [
        [Response.json({ code: "max_cost_exceeded", error: key }, { status: 422 }), "ERR_PIXELROUTER_BUDGET"],
        [Response.json({ code: "invalid_request", error: key }, { status: 422 }), "ERR_PIXELROUTER_PARAMETER"],
        [Response.json({ code: "unavailable", error: key }, { status: 422 }), "ERR_PIXELROUTER_UNAVAILABLE"],
        [Response.json({ code: "content_policy", error: key }, { status: 422 }), "ERR_PIXELROUTER_CONTENT_POLICY"],
        [new Response("<html>" + key + "</html>", { status: 422, headers: { "Content-Type": "text/html" } }), "ERR_PIXELROUTER_PARAMETER"],
        [new Response(JSON.stringify({ code: "max_cost_exceeded", error: key, padding: "x".repeat(20_000) }), { status: 422 }), "ERR_PIXELROUTER_PARAMETER"],
        [Response.json({ code: "content_policy", error: key }, { status: 403 }), "ERR_PIXELROUTER_CONTENT_POLICY"],
        [Response.json({ code: "forbidden", error: key }, { status: 403 }), "ERR_PIXELROUTER_HTTP_403"],
        [new Response("forbidden " + key, { status: 403 }), "ERR_PIXELROUTER_HTTP_403"],
        [Response.json({ code: "invalid_request", error: key }, { status: 415 }), "ERR_PIXELROUTER_HTTP_415"],
    ]) {
        const f = fixture(reply);
        await assert.rejects(f.provider.submit(f.request()), e =>
            e.code === expected && !e.submissionUncertain && !e.retryable && !e.message.includes(key));
        assert.deepEqual(f.calls.map(c => c.url), [root + "/quotes"]);
    }
    const genPolicy = fixture(selected, Response.json({ code: "content_policy", error: key }, { status: 403 }));
    await assert.rejects(genPolicy.provider.submit(genPolicy.request()), e =>
        e.code === "ERR_PIXELROUTER_CONTENT_POLICY" && !e.submissionUncertain && !e.retryable && !e.message.includes(key));
    assert.deepEqual(genPolicy.calls.map(c => c.url), [root + "/quotes", root + "/generations"]);
});

test("Invalid inputs and Idempotency-Key stop before quoting, mismatched or over-budget quotes stop before spending", async () => {
    for (const overrides of [
        { connection: { providerId: "pixelrouter", secret: "pr_test_abc" } },
        { connection: { providerId: "runware", secret: key } },
        { providerModelId: "unlisted" }, { media: { slots: { first_frame: ["http://localhost/image.jpg"] } } },
        { media: { slots: { last_frame: [frame] } } }, { params: { prompt: "vase", field_values: { max_cost: -1 } } },
    ]) {
        const f = fixture();
        await assert.rejects(f.provider.submit({ ...f.request(), ...overrides }), e =>
            /^ProviderRequestError: ERR_/.test(String(e)) && !e.submissionUncertain);
        assert.equal(f.calls.length, 0);
    }
    for (const badKey of ["", "has space", "bad\r\nkey", "café", "a".repeat(129), null, 123]) {
        const f = fixture();
        await assert.rejects(f.provider.submit({ ...f.request(), clientTaskId: badKey }), e =>
            e.code === "ERR_PIXELROUTER_PARAMETER" && !e.submissionUncertain && !e.retryable);
        assert.equal(f.calls.length, 0);
    }
    for (const [clientTaskId, expectedHeader] of [["a", "a"], ["!".repeat(128), "!".repeat(128)], [undefined, null]]) {
        const f = fixture(selected, pending);
        await f.provider.submit({ ...f.request(), clientTaskId });
        const sent = f.calls[1].headers["Idempotency-Key"];
        if (expectedHeader) assert.equal(sent, expectedHeader);
        else assert.match(sent, /^[!-~]{1,128}$/);
    }
    for (const changes of [{ model: "other/model" }, { type: "image" }, { sandbox: true }, { cost_usd: 3 }, { cost_usd: null }, { fallback_cost_usd: 0.4 }]) {
        const f = fixture({ ...selected, ...changes });
        await assert.rejects(f.provider.submit(f.request(model)), e => !e.submissionUncertain);
        assert.equal(f.calls.length, 1);
    }
    for (const autoFallback of [false, true]) {
        const f = fixture({ ...selected, fallback_cost_usd: null }, pending);
        const req = f.request(model);
        req.params = { ...req.params, field_values: { max_cost: 0.5, auto_fallback: autoFallback } };
        const job = await f.provider.submit(req);
        assert.equal(job.status, "IN_PROGRESS");
        assert.equal(f.calls[1].body.max_cost, selected.cost_usd);
    }
});

test("Lost acknowledgements never resubmit, receipts validate cost/output, and minimal failed/unknown receipts are accepted", async () => {
    for (const reply of [
        new Error(key),
        { ...pending, id: "bad" },
        new Response(key, { status: 503 }),
        { ...pending, cost_usd: 0.99 },
        { ...pending, status: "completed", output: "http://localhost/video.mp4" },
        { ...pending, status: "completed", output: "" },
        { ...pending, status: "completed", output: null },
    ]) {
        const f = fixture(selected, reply);
        await assert.rejects(f.provider.submit(f.request()), e => e.submissionUncertain && !e.retryable && !e.message.includes(key));
        assert.equal(f.calls.length, 2);
    }
    for (const failedReply of [
        { ...pending, status: "failed", error: key },
        { id, sandbox: false, status: "failed", status_url: root + "/generations/" + id, refunded: true },
    ]) {
        const f = fixture(selected, failedReply);
        await assert.rejects(f.provider.submit(f.request()), e =>
            e.code === "ERR_PIXELROUTER_GENERATION" && !e.submissionUncertain && !e.retryable && !e.message.includes(key));
        assert.equal(f.calls.length, 2);
    }
    const f = fixture(
        selected,
        pending,
        new Response(key, { status: 429, headers: { "Retry-After": "11" } }),
        { ...pending, id: id.replace("3210", "0000") },
        { ...pending, cost_usd: 0.99 },
        { ...pending, status: "completed", output: "http://localhost/video.mp4" },
        { id, sandbox: false, status: "unknown", status_url: root + "/generations/" + id },
        { id, sandbox: false, status: "failed", status_url: root + "/generations/" + id, model: "other/model" },
        { id, sandbox: false, status: "failed", status_url: root + "/generations/" + id, cost_usd: 0.99 },
        { id, sandbox: false, status: "failed", status_url: root + "/generations/" + id, refunded: true },
        { ...pending, status: "failed", error: key },
    );
    const req = f.request();
    const { operation } = await f.provider.submit(req);
    await assert.rejects(f.provider.poll({ ...req, operation: { ...operation, id: "../balance" } }), { code: "ERR_PIXELROUTER_OPERATION" });
    await assert.rejects(f.provider.poll({ ...req, operation }), e => e.retryable && e.retryAfterMs === 11000);
    await assert.rejects(f.provider.poll({ ...req, operation }), e => e.code === "ERR_PIXELROUTER_RESPONSE" && !e.submissionUncertain);
    await assert.rejects(f.provider.poll({ ...req, operation }), e => e.code === "ERR_PIXELROUTER_RESPONSE" && !e.submissionUncertain);
    await assert.rejects(f.provider.poll({ ...req, operation }), e => e.code === "ERR_PIXELROUTER_RESPONSE" && !e.submissionUncertain);
    assert.deepEqual(plain(await f.provider.poll({ ...req, operation })), { status: "IN_PROGRESS", operation: plain(operation) });
    await assert.rejects(f.provider.poll({ ...req, operation }), e => e.code === "ERR_PIXELROUTER_RESPONSE" && !e.submissionUncertain);
    await assert.rejects(f.provider.poll({ ...req, operation }), e => e.code === "ERR_PIXELROUTER_RESPONSE" && !e.submissionUncertain);
    assert.deepEqual(plain(await f.provider.poll({ ...req, operation })), { status: "FAILED", error: "ERR_PIXELROUTER_GENERATION" });
    assert.deepEqual(plain(await f.provider.poll({ ...req, operation })), { status: "FAILED", error: "ERR_PIXELROUTER_GENERATION" });
    assert.equal(f.calls.filter(c => c.url === root + "/generations").length, 1);
});

test("All 26 catalog entries validate, quote, pin model and submit cleanly", async () => {
    const loader = fixture();
    const entries = [
        ...Object.values(loader.PIXELROUTER_IMAGE_CAPABILITIES).map(cap => ["image", cap]),
        ...Object.values(loader.PIXELROUTER_VIDEO_CAPABILITIES).map(cap => ["video", cap]),
    ];
    assert.equal(Object.keys(loader.PIXELROUTER_IMAGE_CAPABILITIES).length, 14);
    assert.equal(Object.keys(loader.PIXELROUTER_VIDEO_CAPABILITIES).length, 12);
    assert.equal(entries.length, 26);

    for (const [mediaType, cap] of entries) {
        assert.equal(loader.getPixelRouterCapability(cap.provider_model_id, mediaType)?.id, cap.id);
        const resolvedModel = cap.provider_model_id === "auto"
            ? (mediaType === "image" ? "bytedance/seedream-5-5" : "alibaba/wan-3-0-video")
            : cap.provider_model_id;
        const costUsd = mediaType === "image" ? 0.05 : 0.35;
        const quote = { sandbox: false, model: resolvedModel, type: mediaType, cost_usd: costUsd };
        const receipt = mediaType === "image"
            ? { ...quote, id, status: "completed", output: "https://media.example.org/out.png" }
            : { ...quote, id, status: "pending" };
        const f = fixture(quote, receipt);
        const req = f.request(cap.provider_model_id, mediaType);
        req.params = {
            ...req.params,
            aspect_ratio: cap.aspect_ratio.default[0],
            resolution: cap.resolution_variant.default,
            ...(mediaType === "video" && { duration: cap.duration.default }),
        };
        const result = await f.provider.submit(req);
        assert.equal(result.providerTaskId, id);
        assert.equal(result.status, mediaType === "image" ? "COMPLETED" : "IN_PROGRESS");
        assert.equal(f.calls.length, 2);
        assert.equal(f.calls[0].body.model, cap.provider_model_id);
        assert.equal(f.calls[0].body.type, mediaType);
        assert.equal(f.calls[0].body.resolution, cap.resolution_variant.default);
        assert.equal(f.calls[0].body.aspect_ratio, cap.aspect_ratio.default[0]);
        if (mediaType === "video") assert.equal(f.calls[0].body.duration, Number(cap.duration.default));
        assert.equal(f.calls[1].body.model, resolvedModel);
        assert.equal(f.calls[1].body.max_cost, costUsd);
    }
});

test("aspect_ratio is omitted when first_frame and aspect_ratio are supplied together", async () => {
    const withFrame = fixture(selected, pending);
    const reqWithFrame = withFrame.request(model, "video");
    reqWithFrame.params = { ...reqWithFrame.params, aspect_ratio: "9:16", resolution: "720p", duration: "5" };
    reqWithFrame.media = { slots: { first_frame: [frame] } };
    await withFrame.provider.submit(reqWithFrame);
    assert.equal(withFrame.calls[0].body.first_frame, frame);
    assert.equal("aspect_ratio" in withFrame.calls[0].body, false);
    assert.equal("aspect_ratio" in withFrame.calls[1].body, false);

    const withoutFrame = fixture(selected, pending);
    const reqWithoutFrame = withoutFrame.request(model, "video");
    reqWithoutFrame.params = { ...reqWithoutFrame.params, aspect_ratio: "9:16", resolution: "720p", duration: "5" };
    await withoutFrame.provider.submit(reqWithoutFrame);
    assert.equal(withoutFrame.calls[0].body.aspect_ratio, "9:16");
    assert.equal(withoutFrame.calls[1].body.aspect_ratio, "9:16");
});

test("Cancellation propagates across pre-abort, quote abort and generation abort with accurate submissionUncertain", async () => {
    const pre = fixture(selected, pending);
    await assert.rejects(pre.provider.submit({ ...pre.request(), signal: AbortSignal.abort() }), e =>
        e.code === "ERR_PIXELROUTER_ABORTED" && !e.submissionUncertain);
    assert.equal(pre.calls.length, 0);

    const quoteController = new AbortController();
    const quoteAbort = fixture((_url, init) => new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
        quoteController.abort();
    }));
    await assert.rejects(quoteAbort.provider.submit({ ...quoteAbort.request(), signal: quoteController.signal }), e =>
        e.code === "ERR_PIXELROUTER_ABORTED" && !e.submissionUncertain);
    assert.deepEqual(quoteAbort.calls.map(c => c.url), [root + "/quotes"]);

    const genController = new AbortController();
    const genAbort = fixture(selected, (_url, init) => new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
        genController.abort();
    }));
    await assert.rejects(genAbort.provider.submit({ ...genAbort.request(), signal: genController.signal }), e =>
        e.code === "ERR_PIXELROUTER_ABORTED" && e.submissionUncertain && !e.retryable);
    assert.deepEqual(genAbort.calls.map(c => c.url), [root + "/quotes", root + "/generations"]);
});

test("testPixelRouterConnection accepts active Live balances and rejects frozen, sandbox or malformed accounts", async () => {
    const connection = { providerId: "pixelrouter", id: "test", secret: key, metadata: {} };
    for (const available_usd of [4.25, 0]) {
        const f = fixture({ sandbox: false, available_usd, frozen: false });
        await f.testPixelRouterConnection(connection);
        assert.deepEqual(f.calls.map(c => c.url), [root + "/balance"]);
    }
    const frozen = fixture({ sandbox: false, available_usd: 4.25, frozen: true });
    await assert.rejects(frozen.testPixelRouterConnection(connection), e =>
        e.code === "ERR_PIXELROUTER_ACCOUNT_FROZEN" && !e.submissionUncertain && !e.retryable);
    for (const badBalance of [
        { sandbox: true, available_usd: 4.25, frozen: false },
        { sandbox: false, available_usd: null, frozen: false },
        { sandbox: false, available_usd: "4.25", frozen: false },
        { sandbox: false, available_usd: 4.25, frozen: "false" },
    ]) {
        const f = fixture(badBalance);
        await assert.rejects(f.testPixelRouterConnection(connection), e =>
            e.code === "ERR_PIXELROUTER_RESPONSE" && !e.submissionUncertain);
    }
});
