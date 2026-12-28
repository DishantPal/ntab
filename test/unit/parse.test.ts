import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, describe, length, parse } from "../../src/timer/parse.ts";

const at = (time: string) => +new Date(`2026-12-28T${time}:00`);
const now = at("16:53");
const read = (text: string, context = {}) => {
  const { task, min, at, plan, past, bad } = parse(text, { now, ...context });
  return bad ? "bad" : [task, min ?? "-", plan ? "plan" : past ? "past" : "now", plan || past ? (at ? clock(at) : "any") : ""].join("|");
};

test("task and length", () => {
  const same: Record<string, string> = {
    "write report": "write report|-|now|",
    "write report 25": "write report|25|now|",
    "write report for 25 min": "write report|25|now|",
    "call 1h 30m": "call|90|now|",
    "call 1.5h": "call|90|now|",
    "call 2 hours": "call|120|now|",
    "30m client call": "client call|30|now|",
    "room 12 30m": "room 12|30|now|",
    "5 things to fix": "5 things to fix|-|now|",
    "look at": "look at|-|now|",
  };
  for (const [text, want] of Object.entries(same)) assert.equal(read(text), want, text);
});

test("a start time that has passed logs, a later one plans", () => {
  const same: Record<string, string> = {
    "call 1h at 2pm": "call|60|past|2:00pm",
    "call 1h at 6pm": "call|60|plan|6:00pm",
    "call 1h at 6": "call|60|plan|6:00pm", // the 6 nearest to now
    "call 1h at 3": "call|60|past|3:00pm",
    "call 1h from 19:30": "call|60|plan|7:30pm",
    "dinner at 8pm": "dinner|-|plan|8:00pm",
    "30m call at 6pm": "call|30|plan|6:00pm",
    "report 1h later": "report|60|plan|any",
    "report later": "report|-|plan|any",
    "call 5m at 12am": "call|5|past|12:00am",
  };
  for (const [text, want] of Object.entries(same)) assert.equal(read(text), want, text);
});

test("what cannot be used says why", () => {
  for (const text of ["call 1h at 25", "call 1h at 3:75", "call 30h", "call 0m", "call at 2pm", "25m", "call 1h at 13pm"]) assert.equal(read(text), "bad", text);
});

test("editing keeps the old time and never moves a log into the future", () => {
  const ref = at("14:33");
  assert.equal(parse("call 30m", { now, ref }).at, ref);
  assert.equal(parse("call 30m at 2", { now, ref }).at, at("14:00"));
  assert.ok(parse("call 30m at 11pm", { now, ref }).bad);
  assert.deepEqual(parse("gym 45m at 9", { now, ref: at("19:00"), plan: true }).at, at("21:00"));
  assert.equal(parse("gym 45m", { now, ref: at("19:00"), plan: true }).at, null);
  assert.equal(parse("gym 45m at 2pm", { now, ref, plan: true }).plan, true, "a missed plan stays a plan");
});

test("the time part of the text is marked", () => {
  const marked = (text: string) => { const { mark } = parse(text, { now }); return mark ? text.slice(...mark) : ""; };
  assert.equal(marked("  call 1h at 6pm"), " 1h at 6pm");
  assert.equal(marked("call 1h later"), " 1h later");
  assert.equal(marked("30m call"), "30m");
  assert.equal(marked("call"), "");
});

test("words shown under the line", () => {
  assert.equal(describe(parse("call", { now })), "Start with no limit");
  assert.equal(describe(parse("call 25m", { now })), "Start 25m, or log 4:28pm to 4:53pm");
  assert.equal(describe(parse("call 1h at 2pm", { now })), "Log 1h, 2:00pm to 3:00pm");
  assert.equal(describe(parse("call 1h at 6pm", { now })), "Plan 1h, 6:00pm to 7:00pm");
  assert.equal(describe(parse("call later", { now })), "Plan any time");
  assert.deepEqual([0, 5, 60, 95].map(length), ["<1m", "5m", "1h", "1h 35m"]);
});

test("24-hour times are exact, so a suggested time is never read as the other half of the day", () => {
  assert.equal(parse("call 5m at 09:05", { now: at("20:00") }).at, at("09:05"));
  assert.equal(parse("call 5m at 10:15", { now: at("22:00") }).at, at("22:15"), "12-hour clock: the nearest");
  globalThis.localStorage = { getItem: () => "24d" } as unknown as Storage;
  try {
    for (const time of ["00:30", "09:05", "10:15", "12:30", "23:59"]) {
      assert.equal(clock(at(time)), time);
      for (const now of ["00:10", "12:00", "23:00"]) assert.equal(parse(`call 5m at ${time}`, { now: at(now) }).at, at(time), `${time} at ${now}`);
    }
    assert.equal(parse("call 5m at 6", { now }).at, at("18:00"), "a bare hour is still the nearest");
  } finally {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});
