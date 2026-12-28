import assert from "node:assert/strict";
import { test } from "node:test";
import { ENGINES, engineUrl, SITES } from "../../src/engines.ts";
import { suggest } from "../../src/omni.ts";
import type { Pair } from "../../src/storage.ts";

const sites: Pair[] = [["GitHub", "https://github.com/"], ["Mail", "https://mail.google.com/"]];
const opened = ["https://github.com/DishantPal/ntab", "https://news.ycombinator.com/"];
const find = (text: string) => suggest(text, { engine: ENGINES[0], targets: [...SITES, ...ENGINES], sites, opened, now: +new Date("2026-12-28T16:53:00") });
const first = (text: string) => { const row = find(text)[0]; return row?.kind === "go" ? row.url : row?.kind; };

test("Enter searches or opens an address, whatever else is offered", () => {
  assert.equal(first("hello world & co"), "https://www.google.com/search?q=hello%20world%20%26%20co");
  assert.equal(first("next.js"), "https://www.google.com/search?q=next.js");
  assert.equal(first("github.com/x"), "https://github.com/x");
  assert.equal(first("localhost:3000"), "http://localhost:3000/");
  assert.match(first("javascript:alert(1)")!, /^https:\/\/www\.google/);
  assert.equal(first("git"), "https://www.google.com/search?q=git");
});
test("your tiles and pages opened before follow", () => {
  assert.deepEqual(find("git").slice(1).map((row) => row.text), ["GitHub", "github.com/DishantPal/ntab"]);
  assert.deepEqual(find("mail").slice(1).map((row) => row.text), ["Mail"]);
  assert.equal(find("zzz").length, 1);
  assert.deepEqual(find(" "), []);
});
test("@ searches one site", () => {
  assert.equal(find("@").length, 2 + SITES.length + ENGINES.length);
  assert.deepEqual(find("@you").map((row) => row.kind === "fill" && row.fill), ["@youtube "]);
  assert.equal(first("@youtube lofi beats"), "https://www.youtube.com/results?search_query=lofi%20beats");
  assert.equal(first("@gmail from:sam $&"), "https://mail.google.com/mail/u/0/#search/from%3Asam%20%24%26");
  assert.equal(first("@GitHub "), "https://github.com");
  assert.equal(first("@nobody hi"), "https://www.google.com/search?q=%40nobody%20hi");
});
test("@note and @timer", () => {
  assert.equal(first("@note buy milk"), "note");
  assert.equal(first("@note "), "show");
  assert.equal(first("@timer"), "fill");
  const [row] = find("@timer call 1h at 6pm");
  assert.equal(row.text, "Plan 1h, 6:00pm to 7:00pm");
  assert.equal(row.detail, "call");
});
test("an own engine needs a web address with %s", () => {
  assert.equal(engineUrl("example.com/s?q=%s"), "https://example.com/s?q=%s");
  for (const wrong of ["example.com", "javascript:alert('%s')", "https://%s.com/", ""]) assert.equal(engineUrl(wrong), null, wrong);
});
