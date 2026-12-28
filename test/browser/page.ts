import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/** Nothing leaves this computer: images are a dot, other sites say "hi". */
export async function offlineWeb(context: BrowserContext) {
  await context.route((url) => url.protocol.startsWith("http") && url.hostname !== "127.0.0.1", (route) => {
    const { hostname } = new URL(route.request().url());
    if (/xkcd|unsplash/.test(hostname)) return route.fulfill({ contentType: "image/png", body: PNG });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: "hi" });
    return route.fulfill({ status: 404, body: "" });
  });
}
export const saved = (page: Page, key: string) => page.evaluate((name) => localStorage.getItem(name), key);

/** `home` is ntab for someone who has already said their name. Any error on the page fails the test. */
export const test = base.extend<{ home: Page }>({
  home: async ({ context, page }, use) => {
    const errors: string[] = [];
    await offlineWeb(context);
    await context.addInitScript(() => { if (localStorage.name === undefined) localStorage.name = "Dishant"; });
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto("/");
    await use(page);
    expect(errors).toEqual([]);
  },
});
export { expect };
