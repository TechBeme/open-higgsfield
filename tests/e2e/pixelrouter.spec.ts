import { test, expect, mockWorkspace, expectWithinViewport } from "./fixtures";
import en from "../../src/messages/en.json";
import pt from "../../src/messages/pt-BR.json";
import es from "../../src/messages/es.json";

for (const locale of ["en", "pt-BR", "es"] as const) {
    const m = { en, "pt-BR": pt, es }[locale];
    test(`${locale}: Pixel Router connection, image and video controls`, async ({ page }, testInfo) => {
        const state = await mockWorkspace(page);
        state.connectedProviderIds = ["pixelrouter"];
        state.connections = [{ id: "conn_pixelrouter_demo", providerId: "pixelrouter", label: "Pixel Router", enabled: true,
            priority: 100, metadata: {}, secretConfigured: true, lastHealth: "healthy",
            createdAt: "2026-11-03T00:00:00.000Z", updatedAt: "2026-11-03T00:00:00.000Z" }];
        await page.route("**/api/providers/conn_pixelrouter_demo/test", async route => {
            expect(route.request().method()).toBe("POST");
            await route.fulfill({ json: { status: "healthy" } });
        });
        const button = (name: string) => page.getByRole("button", { name, exact: true });
        await page.goto(`/${locale}/settings?provider=pixelrouter`);
        await expect(page.getByRole("heading", { name: "Pixel Router", level: 1, exact: true })).toBeVisible();
        await expect(page.locator('img[src="/providers/pixelrouter.svg"]')).toHaveJSProperty("complete", true);
        await expect(button(m.providers.test)).toBeEnabled();
        await expectWithinViewport(page);
        await page.screenshot({ path: testInfo.outputPath(`pixelrouter-provider-${locale}.png`), fullPage: true, animations: "disabled" });
        await button(m.providers.test).click();
        await expect(page.getByRole("status").filter({ hasText: m.providers.testSuccess })).toBeVisible();

        await page.goto(`/${locale}`);
        const budget = page.getByRole("spinbutton", { name: m.commandBar.fields.max_cost });
        const backup = page.getByRole("switch", { name: m.commandBar.fields.auto_fallback });
        await button(m.commandBar.chooseImageModel).click();
        await expect(page.locator('[data-model-id="pixelrouter__auto_image"]')).toBeVisible();
        await page.locator('[data-model-id="pixelrouter__bytedance__seedream-5-5"]').click();
        await button(m.commandBar.resolution).click();
        await button("3k").click();
        await expect(button(m.commandBar.resolution)).toHaveText("3k");
        await button(m.commandBar.controls).click();
        await expect(budget).toHaveValue("0.25");
        await budget.fill("0.5");
        await expect(backup).not.toBeChecked();
        await backup.click();
        await expect(backup).toBeChecked();
        await expectWithinViewport(page);
        await page.keyboard.press("Escape");
        await expect(budget).toHaveCount(0);

        await button(m.common.video).click();
        await button(m.commandBar.chooseVideoModel).click();
        await expect(page.locator('[data-model-id="pixelrouter__alibaba__wan-3-0-video"]')).toBeVisible();
        await page.locator('[data-model-id="pixelrouter__auto_video"]').click();
        await button(m.commandBar.duration).click();
        await button("10s").click();
        await expect(button(m.commandBar.duration)).toHaveText("10s");
        await button(m.commandBar.controls).click();
        await expect(budget).toHaveValue("2");
        await expect(backup).not.toBeChecked();
        await expectWithinViewport(page);
        expect(state.requests.filter(request => request.path.startsWith("/api/generate"))).toEqual([]);
    });
}
