import { test, expect, mockWorkspace, expectWithinViewport } from "./fixtures";
import en from "../../src/messages/en.json";
import pt from "../../src/messages/pt-BR.json";
import es from "../../src/messages/es.json";

for (const locale of ["en", "pt-BR", "es"] as const) {
    const m = { en, "pt-BR": pt, es }[locale];
    test(`${locale}: AI API connection and image controls`, async ({ page }, testInfo) => {
        const state = await mockWorkspace(page);
        state.connectedProviderIds = ["aiapi-network"];
        state.connections = [{ id: "conn_aiapi_network_demo", providerId: "aiapi-network", label: "AI API", enabled: true,
            priority: 100, metadata: {}, secretConfigured: true, lastHealth: "healthy",
            createdAt: "2026-12-31T00:00:00.000Z", updatedAt: "2026-12-31T00:00:00.000Z" }];
        await page.route("**/api/providers/conn_aiapi_network_demo/test", async route => {
            expect(route.request().method()).toBe("POST");
            await route.fulfill({ json: { status: "healthy" } });
        });
        const button = (name: string) => page.getByRole("button", { name, exact: true });
        await page.goto(`/${locale}/settings?provider=aiapi-network`);
        await expect(page.getByRole("heading", { name: "AI API (aiapi.network)", level: 1, exact: true })).toBeVisible();
        await expect(page.locator('img[src="/providers/aiapi-network.svg"]')).toHaveJSProperty("complete", true);
        await expectWithinViewport(page);
        await page.screenshot({ path: testInfo.outputPath(`aiapi-network-provider-${locale}.png`), fullPage: true, animations: "disabled" });
        await button(m.providers.test).click();
        await expect(page.getByRole("status").filter({ hasText: m.providers.testSuccess })).toBeVisible();

        await page.goto(`/${locale}`);
        await button(m.commandBar.chooseImageModel).click();
        await expect(page.locator('[data-model-id="aiapi-network__z-image-turbo"]')).toBeVisible();
        await page.locator('[data-model-id="aiapi-network__nano-banana-pro"]').click();
        await button(m.commandBar.resolution).click();
        await button("2K").click();
        await expect(button(m.commandBar.resolution)).toHaveText("2K");
        await expectWithinViewport(page);
        await page.screenshot({ path: testInfo.outputPath(`aiapi-network-studio-${locale}.png`), animations: "disabled" });
        expect(state.requests.filter(request => request.path.startsWith("/api/generate"))).toEqual([]);
    });
}
