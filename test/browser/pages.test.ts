import { expect, offlineWeb, test } from "./page.ts";

const PAGES = ["about", "guide", "privacy"];

test("every page has its title, its open tab, working links and no sideways scroll", async ({ page, context }) => {
  await offlineWeb(context);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("response", (response) => { if (response.status() >= 400) errors.push(response.url()); });
  for (const name of PAGES) {
    await page.goto("/" + name);
    await expect(page).toHaveTitle(/ntab/);
    await expect(page.locator("header [aria-current]")).toHaveAttribute("href", name);
    expect(await page.content()).not.toContain("{{");
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 780 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} at ${width}`).toBeLessThanOrEqual(width);
    }
    const links = await page.locator("a, link[rel*=icon]").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href).filter((url) => url.startsWith(location.origin)));
    for (const url of new Set(links)) {
      const answer = await page.request.get(url);
      expect(answer.status(), url).toBe(200);
      const [, part] = url.split("#");
      if (part && part !== "main") expect(await answer.text(), url).toContain(`id="${part}"`);
    }
  }
  expect(errors).toEqual([]);
});

test("the line on the About page answers like ntab", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-28T16:53:00+05:30") });
  await page.goto("/about");
  await page.fill("#line", "call 1h at 6pm");
  await expect(page.locator("#says")).toHaveText("Plan 1h, 6:00pm to 7:00pm");
  await page.click("text=call 1h at 9am");
  await expect(page.locator("#says")).toHaveText("Log 1h, 9:00am to 10:00am");
  await page.clock.runFor(10_000); // the examples no longer play by themselves
  await expect(page.locator("#line")).toHaveValue("call 1h at 9am");
});

test("only the first visit is told what ntab is", async ({ page, context }) => {
  await offlineWeb(context);
  await page.goto("/");
  await expect(page.locator("#intro")).toBeVisible();
  await expect(page.locator("#user")).toBeFocused();
  await page.click("#ready");
  await page.click("#gear");
  await expect(page.locator("#intro")).toBeHidden();
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("someone who uses ntab can still open the pages", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    for (const name of PAGES) {
      await page.goto("/" + name);
      await expect(page.locator("header [aria-current]")).toHaveAttribute("href", name);
    }
    await page.goto("/?from=somewhere");
    await expect(page.locator("#q")).toBeVisible();
  });
});
