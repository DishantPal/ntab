import { expect, saved, test } from "./page.ts";

const editor = ".tiptap[contenteditable=true]";
test.beforeEach(async ({ home: page }) => {
  await page.keyboard.press("n");
  await expect(page.locator(editor)).toBeFocused();
});

test("Markdown turns into formatting and is kept", async ({ page }) => {
  const { keyboard } = page;
  for (const line of ["# Shopping", "[] milk & <b>eggs</b>", "bread", "", "- one", "**bold** and *it* and `a*b`", "", "https://y.com/z ok", "<img src=x onerror=alert(1)>"]) {
    await keyboard.type(line);
    await keyboard.press("Enter");
  }
  const view = page.locator(editor);
  await expect(view.locator("h1")).toHaveText("Shopping");
  await expect(view.locator("ul[data-type=taskList] li")).toHaveCount(2);
  await expect(view.locator("strong")).toHaveText("bold");
  await expect(view.locator("code")).toHaveText("a*b");
  await expect(view.locator("a")).toHaveAttribute("href", "https://y.com/z");
  await expect(view.locator("img[src]")).toHaveCount(0);
  await keyboard.press("Control+Enter");
  await expect(view).not.toBeFocused();
  await view.locator("li input").nth(1).check();
  expect(await saved(page, "note")).toContain('data-checked="true"');
  const text = await view.innerText();
  await page.reload(); // a refresh stays on notes
  expect(await page.locator(editor).innerText()).toBe(text);
});

test("emoji menu: names, recent ones first, not inside words", async ({ page }) => {
  await page.keyboard.type("go :fi");
  await expect(page.locator("#menu div").first()).toContainText("🔥");
  await page.keyboard.press("Enter");
  await page.keyboard.type(" :pizz");
  await expect(page.locator("#menu")).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.type(" :");
  await expect(page.locator("#menu div").first()).toContainText("🍕");
  await page.keyboard.press("Escape");
  await page.keyboard.type(" 10:30 x:fire");
  await expect(page.locator("#menu")).toBeHidden();
});

test("without the editor the note is still shown", async ({ page }) => {
  await page.keyboard.type("precious");
  await page.route("**/notes.js", (route) => route.abort());
  await page.reload();
  await expect(page.locator("#spot .error")).toContainText("Your note is safe");
  await expect(page.locator("#notes")).toHaveText("precious");
});

test("a note from the first version is carried over", async ({ page }) => {
  await page.evaluate(() => { localStorage.removeItem("note"); localStorage.notes = "# Old\n[] milk\n- [x] bread"; });
  await page.reload();
  await expect(page.locator(editor + " h1")).toHaveText("Old");
  await expect(page.locator(editor + " li input:checked")).toHaveCount(1);
});

test("two open tabs show the same note", async ({ page, context }) => {
  await page.keyboard.type("mine");
  const other = await context.newPage();
  await other.goto("/");
  await other.keyboard.press("n");
  await expect(other.locator(editor)).toBeFocused();
  await other.keyboard.type(" too");
  await expect(page.locator(editor)).toHaveText("mine too");
});
