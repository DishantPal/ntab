import { expect, saved, test } from "./page.ts";

const rows = "#found [role=option]";

test("a plain search shows no list; Enter goes", async ({ home: page }) => {
  await page.fill("#q", "hello & co");
  await expect(page.locator("#found")).toBeHidden();
  await page.press("#q", "Enter");
  await page.waitForURL("https://www.google.com/search?q=hello%20%26%20co");
});

test("Ctrl+Enter and Ctrl+click open a new tab and keep this one", async ({ home: page, context }) => {
  await page.fill("#q", "lofi");
  let [tab] = await Promise.all([context.waitForEvent("page"), page.press("#q", "Control+Enter")]);
  await tab.waitForURL("https://www.google.com/search?q=lofi");
  await page.fill("#q", "wiki");
  [tab] = await Promise.all([context.waitForEvent("page"), page.click(rows + " >> text=Wikipedia", { modifiers: ["Control"] })]);
  await tab.waitForURL("https://en.wikipedia.org/**");
  await expect(page).toHaveURL("http://127.0.0.1:8130/");
  await expect(page.locator("#q")).toHaveValue("");
});

test("addresses are remembered, offered and forgotten", async ({ home: page }) => {
  await page.fill("#q", "news.example.org/today");
  await page.press("#q", "Enter");
  await page.waitForURL("https://news.example.org/today");
  await page.goto("/");
  await page.fill("#q", "today");
  await expect(page.locator(rows)).toHaveCount(2);
  await page.hover(rows + " >> nth=1");
  await page.click("text=×");
  await expect(page.locator("#found")).toBeHidden();
  expect(await saved(page, "opened")).toBe("[]");
  await page.click("#toast >> text=Undo");
  await page.fill("#q", "today");
  await page.press("#q", "ArrowDown");
  await page.press("#q", "Enter");
  await page.waitForURL("https://news.example.org/today");
});

test("tiles can be opened from the bar", async ({ home: page }) => {
  await page.fill("#q", "wiki");
  await page.click(rows + " >> text=Wikipedia");
  await page.waitForURL("https://en.wikipedia.org/**");
});

test("@ picks a site, then searches it", async ({ home: page }) => {
  await page.click("#q");
  await page.keyboard.type("@yo");
  await expect(page.locator(rows)).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(page.locator("#q")).toHaveValue("@youtube ");
  await page.keyboard.type("lofi");
  await page.keyboard.press("Enter");
  await page.waitForURL("https://www.youtube.com/results?search_query=lofi");
});

test("@note adds a line, with or without the editor open, and can be undone", async ({ home: page }) => {
  const add = async (text: string) => { await page.fill("#q", "@note " + text); await page.press("#q", "Enter"); };
  await add("buy <b>milk</b>");
  expect(await saved(page, "note")).toBe("<p>buy &lt;b&gt;milk&lt;/b&gt;</p>");
  await page.keyboard.press("Escape");
  await page.click("#tabs >> text=Notes");
  const editor = page.locator(".tiptap[contenteditable=true]");
  await expect(editor).toHaveText("buy <b>milk</b>");
  await add("second");
  await expect(editor.locator("p")).toHaveCount(2);
  await page.click("#toast >> text=Undo");
  await expect(editor.locator("p")).toHaveCount(1);
});

test("@timer starts, logs and plans", async ({ home: page }) => {
  await page.clock.install({ time: new Date("2026-12-28T16:53:00+05:30") });
  await page.reload();
  const run = async (text: string) => { await page.fill("#q", "@timer " + text); await page.press("#q", "Enter"); };
  const state = async () => JSON.parse((await saved(page, "timer"))!);
  await run("write report 25m");
  await expect(page.locator("#tabs [data-show=timer]")).toHaveText(/^Timer 2[45]:/);
  await run("call 1h at 2pm");
  expect((await state()).log).toHaveLength(1);
  await page.click("#toast >> text=Undo");
  expect((await state()).log).toHaveLength(0);
  await run("gym 45m at 7pm");
  expect((await state()).plan[0]).toMatchObject({ task: "gym", min: 45 });
  await run("");
  await expect(page.locator("#timer")).toBeVisible();
});

test("your own engine can be added, used with @ and deleted", async ({ home: page }) => {
  await page.selectOption("#search select", "Add your own…");
  await page.fill("#engine-name", "My Docs");
  await page.fill("#engine-url", "docs.example.com");
  await page.click("#engines >> text=Save");
  await expect(page.locator("#engines .error")).toContainText("%s");
  await page.fill("#engine-url", "docs.example.com/find?q=%s");
  await page.click("#engines >> text=Save");
  await expect(page.locator("#search select")).toHaveValue("My Docs");
  await page.fill("#q", "a b");
  await page.press("#q", "Enter");
  await page.waitForURL("https://docs.example.com/find?q=a%20b");
  await page.goto("/");
  await page.fill("#q", "@mydocs x");
  await page.press("#q", "Enter");
  await page.waitForURL("https://docs.example.com/find?q=x");
  await page.goto("/");
  await page.selectOption("#search select", "Add your own…");
  await page.click("#own .gone");
  await expect(page.locator("#own li")).toHaveCount(0);
  await expect(page.locator("#search select")).toHaveValue("Google");
});
