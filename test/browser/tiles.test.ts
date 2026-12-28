import { expect, saved, test } from "./page.ts";

test("add, check, move and delete a tile, with undo", async ({ home: page }) => {
  const names = () => page.locator(".link").evaluateAll((links) => links.map((link) => link.lastChild!.textContent));
  await page.click(".add");
  for (const wrong of ["", "javascript:alert(1)", "a b"]) {
    await page.fill("#url", wrong);
    await page.click("#site >> text=Save");
    await expect(page.locator("#site .error")).not.toBeEmpty();
  }
  await page.fill("#url", "www.example.com");
  await page.click("#site >> text=Save");
  expect((await names())[5]).toBe("example.com");

  await page.hover(".tile:nth-child(6)");
  await page.click(".tile:nth-child(6) .pen");
  await expect(page.locator("#name")).toBeFocused();
  await page.selectOption("#position", "2");
  await page.click("#site >> text=Save");
  expect((await names())[1]).toBe("example.com");

  // Leaving with X, a click outside or Esc saves nothing.
  for (const leave of [() => page.click("#site .x"), () => page.mouse.click(20, 400), () => page.keyboard.press("Escape")]) {
    await page.hover(".tile:nth-child(2)");
    await page.click(".tile:nth-child(2) .pen");
    await page.fill("#name", "changed");
    await leave();
    await expect(page.locator("#site")).toBeHidden();
    expect((await names())[1]).toBe("example.com");
  }

  await page.hover(".tile:nth-child(2)");
  await page.click(".tile:nth-child(2) .pen");
  await page.click("#delete");
  expect(await names()).not.toContain("example.com");
  await page.click("#toast >> text=Undo");
  expect((await names())[1]).toBe("example.com");
  await expect(page.locator("#toast")).toBeHidden();
  await page.reload();
  expect((await names())[1]).toBe("example.com");
});

test("a saved javascript: tile is never shown", async ({ home: page }) => {
  await page.evaluate(() => localStorage.setItem("sites", JSON.stringify([["bad", "javascript:alert(1)"], ["ok", "https://a.com"], 5])));
  await page.reload();
  await expect(page.locator(".link")).toHaveCount(2);
});

test("shortcuts work outside fields only", async ({ home: page }) => {
  const press = (key: string) => page.keyboard.press(key), away = () => page.evaluate(() => (document.activeElement as HTMLElement).blur());
  const shown = () => page.evaluate(() => sessionStorage.getItem("showing"));
  await press("t");
  await expect(page.locator("#timer .typed input").first()).toBeFocused();
  await page.keyboard.type("acesn?1/");
  expect(await shown()).toBe("timer");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await press("Escape");
  await press("Escape");
  await press("c");
  expect(await shown()).toBe("comic");
  await press("n");
  await expect(page.locator(".tiptap[contenteditable=true]")).toBeFocused();
  await press("Escape");
  await expect(page.locator(".tiptap[contenteditable=true]")).not.toBeFocused(); // the editor lets go on the next frame
  for (const key of ["s", "/"]) {
    await press(key);
    await expect(page.locator("#q")).toBeFocused();
    await expect(page.locator("#q")).toHaveValue("");
    await away();
  }
  await press("a");
  await expect(page.locator("#site-title")).toHaveText("Add site");
  await press("Escape");
  await away();
  await press("?");
  await expect(page.locator("#keys")).toBeVisible();
  await press("Escape");
  await away();
  await press("Shift+S");
  await press("ArrowDown");
  await press("Enter");
  await expect(page.locator("#search select")).toHaveValue("DuckDuckGo");
  await expect(page.locator("#q")).toBeFocused();
  expect(await saved(page, "engine")).toBe("DuckDuckGo");
  await away();
  await press("3");
  await page.waitForURL("https://github.com/**");
});
