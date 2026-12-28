import assert from "node:assert/strict";
import { test } from "node:test";
import { next } from "../../src/timer/suggest.ts";

const at = (time: string) => +new Date(`2026-12-28T${time}:00`);
const now = at("16:53");
const log = [["write report", 45, "15:10"], ["client call", 30, "14:30"], ["write proposal", 60, "13:20"]].map(([task, min, time], i) => ({ id: String(i), task: task as string, min: min as number, at: at(time as string) }));
const words = [["bathroom", "bath", "pain", "painful"], ["bathrobe"]];
const ghost = (raw: string, more = {}) => { const { typed, options } = next(raw, { state: { log, plan: [] }, words, now, ...more }); return (options[0] ?? "").slice(typed.length); };

test("past tasks first, each one once", () => {
  assert.equal(ghost("wri"), "te report");
  assert.deepEqual(next("wri", { state: { log: [...log, ...log], plan: [] }, now }).options, ["write report", "write proposal"]);
  assert.equal(ghost("w"), "", "one letter is too early");
});
test("then words: used before, common, and the big list only from 3 letters", () => {
  assert.equal(ghost("fix prop"), "osal");
  assert.equal(ghost("fix invo"), "ice");
  assert.equal(ghost("paint the bathr"), "oom");
  assert.equal(ghost("paint the bathr", { words: null }), "");
  assert.equal(ghost("pain"), "", "a whole word is left alone");
});
test("then the usual length, then a time", () => {
  assert.equal(ghost("write report "), "45m");
  assert.equal(ghost("write report"), " 45m");
  assert.equal(ghost("plan week "), "30m");
  assert.equal(ghost("plan week 4"), "5m");
  assert.equal(ghost("gym 30m "), "at 5:00pm");
  assert.equal(ghost("gym 30m l"), "ater");
  assert.equal(ghost("gym 30m ", { state: { log, plan: [{ id: "p", task: "x", min: 60, at: at("18:00") }] } }), "at 7:00pm");
});
test("an empty line only offers when asked", () => {
  assert.equal(next("", { state: { log, plan: [] }, now }).idle, true);
});
