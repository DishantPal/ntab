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

test("the About page works like ntab and saves nothing of it", async ({ page, context }) => {
  await offlineWeb(context);
  await page.goto("/about");
  await page.keyboard.press("s");
  await expect(page.locator("#q")).toBeFocused();
  await page.keyboard.type("@timer read later");
  await page.keyboard.press("Enter");
  await expect(page.locator(".entry")).toContainText("read");
  await page.keyboard.press("t");
  await expect(page.locator("#line")).toBeFocused();
  await page.fill("#line", "write report 25m");
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle(/^2[45]:\d\d write report$/);
  await page.click("#run button");
  await expect(page).toHaveTitle(/ntab/);
  await expect(page.locator(".entry")).toHaveCount(2);

  await page.fill("#q", "@note buy milk");
  await page.press("#q", "Enter");
  await expect(page.locator("#note")).toContainText("buy milk");
  await page.keyboard.press("n");
  await expect(page.locator("#note [contenteditable=true]")).toBeFocused();
  await page.keyboard.type(" and bread");
  await expect(page.locator("#note")).toContainText("buy milk and bread");

  await page.click("text=Dunes");
  await expect(page.locator("#credit")).toContainText("Jeremy Bishop");
  await expect(page.locator(".sky img")).toHaveAttribute("src", /unsplash/);
  expect(await page.evaluate(() => ["note", "notes", "timer", "theme"].filter((key) => key in localStorage))).toEqual([]);
});

test("a search on the About page opens beside it", async ({ page, context }) => {
  await offlineWeb(context);
  await page.goto("/about");
  await page.fill("#q", "@youtube lofi");
  const [opened] = await Promise.all([context.waitForEvent("page"), page.press("#q", "Enter")]);
  expect(opened.url()).toContain("youtube.com/results?search_query=lofi");
  await expect(page).toHaveURL(/about/);
});

test("the Guide explains a pressed key and shows one browser's steps", async ({ page }) => {
  await page.goto("/guide");
  await page.keyboard.press("t");
  await expect(page.locator("#does")).toContainText("timer");
  await page.click("#board [data-key=a]");
  await expect(page.locator("#does")).toContainText("Add a site");
  await expect(page.locator("[data-browser]:visible")).toHaveCount(1);
  await page.click(".switch >> text=Firefox");
  await expect(page.locator("[data-browser=Firefox]")).toBeVisible();
});

test("the Privacy page counts what is stored and never shows it", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.locator(".holds")).toContainText("Nothing of yours");
  await page.evaluate(() => { localStorage.name = "Dishant"; localStorage.note = "<p>secret</p>"; localStorage.sites = '[["a","https://a.co"]]'; });
  await page.reload();
  await expect(page.locator(".holds")).toContainText("1 site");
  await expect(page.locator(".holds")).not.toContainText(/Dishant|secret/);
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
