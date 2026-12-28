import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../../src/worker.ts";

let down = false;
globalThis.fetch = (async (url: string) => {
  if (down) return new Response("", { status: 500 });
  const number = Number(url.match(/\/(\d+)\//)?.[1] ?? 3300);
  assert.notEqual(number, 404);
  return Response.json({ num: number, safe_title: "T", img: "https://imgs.xkcd.com/comics/x.png", alt: "a" });
}) as typeof fetch;
const get = (path: string, init?: RequestInit) => worker.fetch(new Request("https://x" + path, init));

test("days get different comics, the same day the same one", async () => {
  const seen = new Set<number>();
  for (let seed = 20800; seed < 21800; seed++) seen.add((await (await get("/comic?seed=" + seed)).json()).num);
  assert.ok(seen.size > 850 && Math.min(...seen) >= 1 && Math.max(...seen) <= 3300);
  assert.deepEqual(await (await get("/comic?seed=5")).json(), await (await get("/comic?seed=5")).json());
});
test("wrong requests", async (t) => {
  for (const seed of ["-1", "x", "1.5"]) assert.equal((await get("/comic?seed=" + seed)).status, 400);
  assert.equal((await get("/other")).status, 404);
  assert.equal((await get("/comic?seed=1", { method: "POST" })).status, 404);
  t.mock.method(console, "error", () => {});
  down = true;
  assert.equal((await get("/comic?seed=1")).status, 502);
});
