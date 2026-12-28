import { readFile, writeFile } from "node:fs/promises";
import { expect, offlineWeb, saved, test } from "./page.ts";

test("first visit asks for a name and the defaults, once", async ({ page, context }) => {
  await offlineWeb(context);
  await page.goto("/");
  await expect(page.locator("#title")).toHaveText("Welcome");
  await expect(page.locator(".grid")).toBeHidden();
  await expect(page.locator("#restore")).toBeVisible();
  await page.fill("#user", "<b>Dishant");
  await expect(page.locator("#greeting")).toContainText("<b>Dishant");
  await page.selectOption("#start", "timer");
  await page.click("text=Start");
  await page.reload();
  await expect(page.locator("#settings")).toBeHidden();
  await expect(page.locator("#timer")).toBeVisible();
});

test("comic: one a day, another on request, enlarge", async ({ home: page }) => {
  const title = page.locator("#card a");
  const first = await title.innerText();
  await page.click("text=Another");
  await expect(title).not.toHaveText(first);
  await page.reload();
  await expect(title).toHaveText(first);
  await page.click("#comic");
  await expect(page.locator("#zoom p")).toHaveText("hover joke");
  await page.click("#zoom");
  await page.route("**/comic?*", (route) => route.abort());
  await page.evaluate(() => localStorage.removeItem("comic"));
  await page.reload();
  await expect(title).toContainText("xkcd:");
});

test("nothing above the spot moves when it changes", async ({ home: page }) => {
  const top = async () => (await page.locator("nav").boundingBox())!.y;
  const before = await top();
  for (const tab of ["Notes", "Timer", "Comic"]) {
    await page.click(`#tabs >> text=${tab}`);
    expect(Math.abs((await top()) - before)).toBeLessThan(1);
  }
});

test("settings: background, own photo, clock", async ({ home: page }) => {
  const background = () => page.evaluate(() => document.body.style.background);
  await page.click("#gear");
  expect(await page.locator("#settings").evaluate((box) => box.scrollHeight <= box.clientHeight)).toBe(true);
  await page.click(".grid >> text=Ocean");
  expect(await background()).toContain("1468657988500");
  await page.click(".grid >> text=None");
  expect(await background()).toBe("");
  const photo = Buffer.from(await page.evaluate(() => { const canvas = Object.assign(document.createElement("canvas"), { width: 4000, height: 3000 }); canvas.getContext("2d")!.fillRect(0, 0, 4000, 3000); return canvas.toDataURL("image/jpeg").split(",")[1]; }), "base64");
  await page.setInputFiles("#file", { name: "a.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect.poll(() => saved(page, "theme")).toBe("photo");
  await page.setInputFiles("#file", { name: "b.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no") });
  await expect(page.locator("#looks .error")).toContainText("could not read");
  await expect(page.locator("#clock")).toBeHidden();
});

test("clock: six choices, and the Timer follows 24 hours", async ({ home: page }) => {
  await page.clock.install({ time: new Date("2026-12-28T17:17:00+05:30") });
  await page.evaluate(() => { localStorage.clock = "on"; localStorage.timer = JSON.stringify({ log: [{ id: "a", task: "work", min: 5, at: Date.now() - 6e5 }], plan: [], run: null }); });
  await page.reload();
  await expect(page.locator("#clock")).toHaveText("5:17 PM"); // the first version's checkbox
  await page.click("#tabs >> text=Timer");
  await expect(page.locator(".entry time")).toHaveText("5:07pm");
  await page.click("#gear");
  await expect(page.locator("#clock-choice option")).toHaveText(["Off", "5:17 PM", "17:17", "5:17 PM · Mon, 28 Dec", "17:17 · Mon, 28 Dec", "Mon, 28 Dec"]);
  await page.selectOption("#clock-choice", "24d");
  await page.click("#settings >> text=Done");
  await expect(page.locator("#clock b")).toHaveText("17:17");
  await expect(page.locator("#clock span")).toHaveText("Mon, 28 Dec");
  expect(await page.evaluate(() => document.documentElement.scrollHeight), "no scrolling on a laptop").toBeLessThanOrEqual(760);
  await expect(page.locator(".entry time")).toHaveText("17:07");
  await page.clock.runFor(60_000);
  await expect(page.locator("#clock b")).toHaveText("17:18");
  await page.click("#gear");
  await page.selectOption("#clock-choice", "off");
  await expect(page.locator("#clock")).toBeHidden();
});

test("every icon the page names is there", async ({ home: page }) => {
  for (const url of await page.locator("link[rel*=icon]").evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href))) expect((await page.request.get(url)).status(), url).toBe(200);
});

test("greetings change on every load", async ({ home: page }) => {
  let last = "";
  for (let i = 0; i < 8; i++) {
    await page.reload();
    const now = await page.locator("#greeting").innerText();
    expect(now).toContain("Dishant");
    expect(now).not.toBe(last);
    last = now;
  }
});

test("backup: everything comes back, and restoring can be undone", async ({ home: page }) => {
  await page.evaluate(() => { localStorage.note = "<p>kept</p>"; localStorage.timer = JSON.stringify({ log: [{ id: "a", task: "work", min: 5, at: Date.now() - 6e5 }], plan: [], run: null }); });
  await page.reload();
  await page.click("#gear");
  const [file] = await Promise.all([page.waitForEvent("download"), page.click("#download")]);
  expect(file.suggestedFilename()).toMatch(/^ntab-backup-\d{4}-\d\d-\d\d\.json$/);
  const path = await file.path();
  expect(JSON.parse(await readFile(path, "utf8")).data).not.toHaveProperty("comic");

  await page.evaluate(() => { localStorage.clear(); localStorage.name = "Other"; localStorage.sites = "[]"; });
  await page.reload();
  await page.click("#gear");
  await page.setInputFiles("#backup", path);
  await expect(page.locator("#greeting")).toContainText("Dishant");
  expect(await saved(page, "note")).toBe("<p>kept</p>");
  await page.click("#tabs >> text=Timer");
  await expect(page.locator(".entry")).toContainText("work");
  await page.click("#toast >> text=Undo");
  await expect(page.locator("#greeting")).toContainText("Other");
  expect(await saved(page, "note")).toBeNull();
  await expect(page.locator(".link")).toHaveCount(1);
});

test("backup: a harmful or wrong file cannot do anything", async ({ home: page }) => {
  await page.click("#gear");
  const restore = (value: unknown) => page.setInputFiles("#backup", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(typeof value === "string" ? value : JSON.stringify(value)) });
  await restore("nope");
  await expect(page.locator("#settings > .error")).toContainText("not an ntab backup");
  await restore({ app: "ntab", version: 1, data: {
    note: '<p onclick="hacked=1">hi</p><img src=x onerror="hacked=1"><script>hacked=1</script><svg onload="hacked=1"></svg><a href="javascript:hacked=1">x</a>',
    sites: JSON.stringify([["x", "javascript:hacked=1"], ["ok", "https://ok.com/"]]), photo: '"), url(https://evil.com/x', theme: "photo", timer: '{"log":[1]}', other: "no",
  } });
  await expect(page.locator("#toast")).toContainText("restored");
  expect(await saved(page, "note")).toBe('<p>hi</p><a target="_blank" rel="noopener noreferrer">x</a>');
  expect(await saved(page, "photo")).toBeNull();
  expect(await saved(page, "other")).toBeNull();
  await expect(page.locator(".link")).toHaveCount(2);
  await page.click("#tabs >> text=Notes");
  await page.reload();
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("works offline, and a new version arrives on the next visit", async ({ page, context }) => {
    await context.addInitScript(() => { localStorage.name = "Dishant"; });
    await page.goto("/");
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator(".link")).toHaveCount(6);
    await page.keyboard.press("n");
    await expect(page.locator(".tiptap[contenteditable=true]")).toBeFocused();
    await page.click("#tabs >> text=Timer");
    await page.fill("#timer input", "paint the bathr");
    await expect(page.locator("#timer .typed i").first()).toHaveText("oom");
    await context.setOffline(false);
    const file = new URL("../../dist/index.html", import.meta.url), old = await readFile(file, "utf8");
    try {
      await writeFile(file, old.replace("<title>New Tab", "<title>Updated"));
      await page.reload();
      await expect(async () => { await page.reload(); await expect(page).toHaveTitle("Updated", { timeout: 300 }); }).toPass();
    } finally {
      await writeFile(file, old);
    }
  });
});

test("fits a phone", async ({ home: page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const tab of ["Comic", "Notes", "Timer"]) {
    await page.click(`#tabs >> text=${tab}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
