import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { clean, createStore, left, merge, noteChanges, type State } from "../../src/timer/store.ts";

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
  assert.deepEqual(clean(null), { log: [], plan: [], run: null, runT: 0, gone: {} });
  const good = { id: "a", task: "a", min: 1, at: 1 };
  const state = clean({ log: [good, { ...good, at: "x" }, { ...good, task: 5 }, null, 7], plan: "no", run: { id: "r", task: "r", min: "1", at: 1 } });
  assert.deepEqual(state, { log: [good], plan: [], run: null, runT: 0, gone: {} });
});

// Two copies that change apart from each other, then meet.
const empty = clean(null);
const edit = (state: State, now: number, change: (draft: State) => void) => { const draft = structuredClone(state); change(draft); return noteChanges(state, draft, now); };
const entry = (id: string, min = 5) => ({ id, task: "task " + id, min, at: 1000 });
const meet = (a: State, b: State) => {
  const joined = merge(a, b);
  assert.deepEqual(merge(b, a), joined, "the order does not matter");
  assert.deepEqual(merge(joined, a), joined, "again changes nothing");
  assert.deepEqual(merge(joined, b), joined);
  return joined;
};
test("sync: entries of both sides are kept, the newer edit wins", () => {
  const start = edit(empty, 1, (draft) => { draft.log.push(entry("a")); });
  const one = edit(start, 2, (draft) => { draft.log.push(entry("b")); draft.log[0].min = 10; });
  const two = edit(start, 3, (draft) => { draft.plan.push(entry("c")); draft.log[0].min = 20; });
  const joined = meet(one, two);
  assert.deepEqual(joined.log.map(({ id, min }) => [id, min]), [["a", 20], ["b", 5]]);
  assert.deepEqual(joined.plan.map(({ id }) => id), ["c"]);
});
test("sync: a deleted entry stays deleted, unless undone or edited later", () => {
  const start = edit(empty, 1, (draft) => { draft.log.push(entry("a")); });
  const removed = edit(start, 5, (draft) => { draft.log = []; });
  assert.equal(meet(start, removed).log.length, 0);
  const undone = edit(removed, 6, (draft) => { draft.log.push(entry("a")); });
  assert.equal(meet(undone, removed).log.length, 1);
  assert.equal(meet(removed, edit(start, 7, (draft) => { draft.log[0].task = "changed"; })).log.length, 1);
});
test("sync: entries from before change times existed survive", () => {
  const old = clean({ log: [entry("a")], plan: [], run: null });
  assert.equal(meet(old, empty).log.length, 1);
  assert.equal(meet(old, edit(old, 5, (draft) => { draft.log = []; })).log.length, 0);
});
test("sync: running timers", () => {
  const run = (id: string, at: number) => ({ id, task: id, min: null, at });
  const running = edit(empty, 1000, (draft) => { draft.run = run("x", 1000); });
  const stopped = edit(running, 200_000, (draft) => { draft.run = null; draft.log.push({ ...entry("x"), at: 1000 }); });
  assert.equal(meet(running, stopped).run, null);
  assert.equal(meet(running, stopped).log.length, 1);
  assert.equal(meet(running, empty).run?.id, "x");
  const other = edit(empty, 601_000, (draft) => { draft.run = run("y", 601_000); });
  const both = meet(running, other);
  assert.equal(both.run?.id, "y");
  assert.deepEqual(both.log.map(({ id, min }) => [id, min]), [["x", 10]], "the older one is logged, not lost");
});
