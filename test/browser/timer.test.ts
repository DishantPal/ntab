import { expect, saved, test } from "./page.ts";

const main = "#timer > .line input";
const entries = "#timer .entry";
test.beforeEach(async ({ home: page }) => {
  await page.clock.install({ time: new Date("2026-12-28T16:53:00+05:30") });
  await page.reload();
  await page.keyboard.press("t");
  await expect(page.locator(main)).toBeFocused();
});

test("Shift+Enter logs, Tab completes the task and its usual length", async ({ page }) => {
  await page.keyboard.type("write report 45m");
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator(entries)).toHaveText(["4:08pmwrite report45m×"]);
  await page.keyboard.type("wri");
  await expect(page.locator("#timer .typed i").first()).toHaveText("te report");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.locator(main)).toHaveValue("write report 45m");
  await page.fill(main, "read");
  await page.keyboard.press("Shift+Enter"); // no length yet: it is filled in
  await expect(page.locator(main)).toHaveValue("read 30m");
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator(entries)).toHaveCount(2);
});

test("a countdown ends by itself, says so and is logged", async ({ page }) => {
  await page.keyboard.type("focus 1m");
  await page.keyboard.press("Enter");
  await expect(page.locator("#run")).toContainText("focus");
  await page.keyboard.type("next thi");
  await page.clock.runFor(30_000);
  await expect(page).toHaveTitle(/^0:30 focus$/);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("c"); // it also ends while another tab is shown
  await page.clock.runFor(31_000);
  await expect(page.locator("#toast")).toContainText("1m done: focus");
  await expect(page.locator("#tabs [data-show=timer]")).toHaveText("Timer");
  expect(JSON.parse((await saved(page, "timer"))!)).toMatchObject({ run: null, log: [{ task: "focus", min: 1 }] });
});

test("two open tabs give one entry", async ({ page, context }) => {
  const other = await context.newPage();
  await other.clock.install({ time: new Date("2026-12-28T16:53:00+05:30") });
  await other.goto("/");
  await page.keyboard.type("focus 1m");
  await page.keyboard.press("Enter");
  await expect(other.locator("#tabs [data-show=timer]")).toHaveText(/^Timer /);
  await Promise.all([page.clock.runFor(65_000), other.clock.runFor(65_000)]);
  expect(JSON.parse((await saved(page, "timer"))!).log).toHaveLength(1);
});

test("a timer survives a reload, and one that ended meanwhile is logged with its own length", async ({ page }) => {
  await page.keyboard.type("focus 25m");
  await page.keyboard.press("Enter");
  await page.clock.runFor(60_000);
  await page.reload();
  await expect(page.locator("#run b")).toHaveText(/^2[34]:/);
  await page.clock.setSystemTime(new Date("2026-12-28T19:00:00+05:30"));
  await page.reload();
  await expect(page.locator(entries)).toHaveText(["4:53pmfocus25m×"]);
});

test("plan, start, edit, clear and undo", async ({ page }) => {
  for (const text of ["client call 1h at 6pm", "write report 1h later"]) {
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.type("gym 30m ");
  await page.keyboard.press("Tab"); // when the last plan ends
  await page.keyboard.press("Enter");
  await expect(page.locator(entries)).toHaveText(["6:00pmclient call1hStart×", "7:00pmgym30mStart×", "laterwrite report1hStart×"]);

  await page.click("#timer .open >> nth=1");
  const edit = page.locator(".entries .line input");
  await expect(edit).toBeFocused();
  await expect(edit).toHaveValue("gym 30m at 7:00pm");
  await edit.fill("gym 45m at 9");
  await edit.press("Enter");
  await expect(page.locator(entries).nth(1)).toHaveText("9:00pmgym45mStart×");

  await page.click("[aria-label='Start client call']");
  await page.clock.runFor(10 * 60_000);
  await page.click("#run >> text=Stop");
  await expect(page.locator(entries).last()).toHaveText("4:53pmclient call10m×");

  await page.click("text=Clear plan");
  await expect(page.locator(entries)).toHaveCount(1);
  await page.click("#toast >> text=Undo");
  await expect(page.locator(entries)).toHaveCount(3);
  await page.click("[aria-label='Delete gym']");
  await page.click("#toast >> text=Undo");
  await expect(page.locator(entries)).toHaveCount(3);

  await page.clock.setSystemTime(new Date("2026-12-29T09:00:00+05:30"));
  await page.reload();
  await expect(page.locator("h3")).toHaveText(["Planned, 1h 45m", "Yesterday, 10m"]);
  await expect(page.locator(entries).first()).toContainText("later");
});

test("still works when the word list cannot load", async ({ page }) => {
  await page.route("**/words.txt", (route) => route.abort());
  await page.reload();
  await page.fill(main, "fix invo");
  await expect(page.locator("#timer .typed i").first()).toHaveText("ice");
});
