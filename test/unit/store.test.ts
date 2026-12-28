import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { clean, createStore, left } from "../../src/timer/store.ts";

let kept: Record<string, string>, full = false;
globalThis.localStorage = { getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => { if (full) throw new Error("full"); kept[key] = value; } } as Storage;
beforeEach(() => { kept = {}; full = false; mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 }); });
const pass = (min: number) => mock.timers.tick(min * 60_000);

test("starting a new one logs the one before", () => {
  const store = createStore();
  store.start("one", null);
  pass(10);
  store.start("two", 25);
  assert.deepEqual(store.state.log.map(({ task, min }) => [task, min]), [["one", 10]]);
  assert.equal(store.state.run?.task, "two");
});
test("a countdown that ran out is logged once, even from two tabs, with its own length", () => {
  const one = createStore(), two = createStore();
  one.start("focus", 25);
  const before = kept.timer;
  pass(24);
  one.finish();
  assert.ok(one.state.run, "not yet");
  pass(600);
  assert.ok(left(one.state.run) <= 0);
  one.finish();
  const after = kept.timer;
  kept.timer = before; // the other tab had not seen the change
  two.finish();
  assert.equal(kept.timer, after);
  assert.deepEqual(JSON.parse(after).log.map(({ min }: { min: number }) => min), [25]);
});
test("a tab builds on what another tab saved", () => {
  const one = createStore(), two = createStore();
  one.add("log", { id: "a", task: "a", min: 1, at: 1 });
  two.add("log", { id: "b", task: "b", min: 1, at: 2 });
  assert.equal(two.state.log.length, 2);
  two.add("log", { id: "b", task: "changed", min: 1, at: 2 });
  assert.equal(two.state.log.length, 2);
});
test("starting a plan takes it off the plan", () => {
  const store = createStore();
  store.add("plan", { id: "p", task: "gym", min: 30, at: null });
  store.start("gym", 30, "p");
  assert.equal(store.state.plan.length, 0);
});
test("when saving fails, nothing changes and the caller is told", () => {
  const store = createStore();
  full = true;
  assert.equal(store.start("x", null), false);
  assert.equal(store.state.run, null);
});
test("broken saved data is dropped, not shown", () => {
  assert.deepEqual(clean(null), { log: [], plan: [], run: null });
  const good = { id: "a", task: "a", min: 1, at: 1 };
  const state = clean({ log: [good, { ...good, at: "x" }, { ...good, task: 5 }, null, 7], plan: "no", run: { id: "r", task: "r", min: "1", at: 1 } });
  assert.deepEqual(state, { log: [good], plan: [], run: null });
});
