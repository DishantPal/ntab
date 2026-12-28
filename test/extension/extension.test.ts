import { chromium, expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { offlineWeb } from "../browser/page.ts";

// A browser with the extension in it. Uses Playwright's Chromium: Chrome itself no longer loads extensions this way.
const folder = new URL("../../dist-extension-test", import.meta.url).pathname;
const test = base.extend<{ context: BrowserContext; site: Page; tab: () => Promise<Page> }>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: process.env.CHROMIUM ? undefined : "chromium", executablePath: process.env.CHROMIUM, headless: !process.env.CHROMIUM,
      args: [...(process.env.CHROMIUM ? ["--headless=new"] : []), `--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
      timezoneId: "Asia/Kolkata", viewport: { width: 1280, height: 760 },
    });
    await offlineWeb(context);
    await use(context);
    await context.close();
  },
  site: async ({ context }, use) => { const page = await context.newPage(); await page.goto("http://127.0.0.1:8130/"); await use(page); },
  tab: async ({ context }, use) => {
    const errors: string[] = [];
    await use(async () => {
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(String(error)));
      page.on("console", (message) => { if (/Content Security Policy/.test(message.text())) errors.push(message.text()); });
      await page.goto("chrome://newtab/");
      expect(page.url()).toMatch(/^chrome-extension:/);
      return page;
    });
    expect(errors).toEqual([]);
  },
});
const synced = (page: Page) => expect.poll(() => page.evaluate(() => !!localStorage.synced && !document.querySelector("iframe"))).toBe(true);
const keep = (page: Page, data: Record<string, string>) => page.evaluate((all) => { localStorage.clear(); Object.assign(localStorage, all); }, data);
const task = (id: string, name: string) => ({ id, task: name, min: 5, at: Date.now() - 6e5 });
const timer = (...log: object[]) => JSON.stringify({ log, plan: [], run: null });
const TILES = JSON.stringify([["Mine", "https://mine.example.com/"]]);

test("first install brings over what the site already has, without asking anything", async ({ site, tab }) => {
  // Saved by a version that did not note changes.
  await keep(site, { name: "Dishant", sites: TILES, note: "<p>my note</p>", spot: "timer", clock: "24", engine: "Claude", timer: timer(task("a", "old work")) });
  const page = await tab();
  await synced(page);
  await expect(page.locator("#greeting")).toContainText("Dishant");
  await expect(page.locator(".link").first()).toHaveText(/Mine$/);
  await expect(page.locator("#clock b")).toHaveText(/^\d\d:\d\d$/);
  await expect(page.locator(".entry")).toContainText("old work");
  await expect(page.locator("#settings")).toBeHidden();
  await expect(page.locator("#search select")).toHaveValue("Browser default");
  await page.click("#tabs >> text=Notes");
  await expect(page.locator(".tiptap[contenteditable=true]")).toHaveText("my note");
  expect(await site.evaluate(() => localStorage.note)).toBe("<p>my note</p>");
});

test("changes go both ways, and a deleted entry does not come back", async ({ site, tab }) => {
  await keep(site, { name: "Dishant", spot: "timer", sites: TILES, timer: timer(task("a", "first"), task("b", "second")) });
  await site.reload();
  await site.click("#tabs >> text=Timer");
  const page = await tab();
  await synced(page);
  // Here: delete one, log one, delete the tile. The open site shows it.
  await page.click("[aria-label='Delete first']");
  await page.fill("#timer .line input", "third 5m");
  await page.press("#timer .line input", "Shift+Enter");
  await page.hover(".tile");
  await page.click(".pen");
  await page.click("#delete");
  await expect(site.locator(".entry")).toHaveCount(2, { timeout: 8000 });
  await expect(site.locator(".entries")).not.toContainText("first");
  await expect(site.locator(".link")).toHaveCount(1);
  // There: a note and a name. The next new tab has them.
  await site.fill("#q", "@note from the site");
  await site.press("#q", "Enter");
  await site.click("#gear");
  await site.fill("#user", "Pal");
  await site.click("#ready");
  const next = await tab();
  await expect(next.locator("#greeting")).toContainText("Pal");
  expect(await next.evaluate(() => localStorage.note)).toBe("<p>from the site</p>");
  await expect(next.locator(".entries")).not.toContainText("first");
  await expect(page.locator("#greeting")).toContainText("Pal"); // the first tab follows
});

test("clearing the site's data brings it back from the extension", async ({ site, tab }) => {
  await keep(site, { name: "Dishant", note: "<p>keep me</p>" });
  await synced(await tab());
  await site.evaluate(() => localStorage.clear());
  await synced(await tab());
  await expect.poll(() => site.evaluate(() => localStorage.note)).toBe("<p>keep me</p>");
});

test("without the site it works alone, and the site still wins when they first meet", async ({ context, site, tab }) => {
  await keep(site, { name: "Dishant", sites: TILES });
  await context.route("**/sync", (route) => route.abort());
  const page = await tab();
  await expect(page.locator("#title")).toHaveText("Welcome", { timeout: 4000 });
  await page.fill("#user", "Someone");
  await page.click("#ready");
  await page.press("body", "t");
  await page.fill("#timer .line input", "alone 5m");
  await page.press("#timer .line input", "Shift+Enter");
  await context.unroute("**/sync");
  const next = await tab();
  await synced(next);
  await expect(next.locator("#greeting")).toContainText("Dishant");
  expect(await site.evaluate(() => [localStorage.name, localStorage.sites, JSON.parse(localStorage.timer).log.length])).toEqual(["Dishant", TILES, 1]);
});

test("a slow site: the welcome form comes anyway, and goes away when the site has the name", async ({ context, site }) => {
  await keep(site, { name: "Dishant" });
  await context.route("**/sync", async (route) => { await new Promise((done) => setTimeout(done, 3500)); await route.continue(); });
  const page = await context.newPage();
  await page.goto("chrome://newtab/", { waitUntil: "commit" }); // the page only counts as loaded once the slow part is
  await expect(page.locator("#settings")).toBeVisible({ timeout: 3300 });
  await expect(page.locator("#greeting")).toContainText("Dishant", { timeout: 8000 });
  await expect(page.locator("#settings")).toBeHidden();
});

test("the welcome form does not interrupt someone who is typing", async ({ context, tab }) => {
  await context.route("**/sync", (route) => route.abort());
  const page = await tab();
  await page.fill("#q", "half a thought");
  await page.waitForTimeout(3000);
  await expect(page.locator("#settings")).toBeHidden();
});

test("searches with the browser's own engine, and shows the comic", async ({ site, tab }) => {
  await keep(site, { name: "Dishant" });
  const page = await tab();
  await expect(page.locator("#card a")).toContainText("xkcd: C");
  await page.fill("#q", "50% of cats & dogs");
  const [request] = await Promise.all([page.waitForRequest((request) => request.isNavigationRequest() && /search/.test(request.url())), page.press("#q", "Enter")]);
  expect(new URL(request.url()).searchParams.get("q")).toBe("50% of cats & dogs");
});

test("the sync page tells nobody else anything", async ({ context, site }) => {
  await keep(site, { name: "Dishant", note: "<p>secret</p>" });
  const other = await context.newPage();
  await other.goto("http://127.0.0.1:8130/words-license.txt"); // the same address, so even its storage is within reach
  const heard = await other.evaluate(() => new Promise<unknown[]>((resolve) => {
    const messages: unknown[] = [], frame = document.createElement("iframe");
    addEventListener("message", ({ data }) => messages.push(data));
    frame.src = "/sync";
    frame.onload = () => { frame.contentWindow!.postMessage({ ntab: "give", want: ["note"], pack: { times: { name: 9e15 }, data: { name: "hacked" } } }, "*"); setTimeout(() => resolve(messages), 500); };
    document.body.append(frame);
  }));
  expect(heard).toEqual([]);
  expect(await site.evaluate(() => localStorage.name)).toBe("Dishant");
});
