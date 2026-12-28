// Reads one line: a task, how long, and optionally when.
// "write report 25m" · "30m client call" · "call 1h at 2pm" · "gym 45m later"
import { get } from "../storage.ts";

export const MINUTE = 6e4;

export interface Parsed {
  task: string;
  min?: number;
  at?: number | null; // null: planned, no fixed time
  plan?: boolean;
  past?: boolean; // the line gives a start time that has passed
  mark?: [from: number, to: number]; // the part of the text that is about time
  bad?: string;
}
export interface Context {
  now?: number;
  ref?: number; // editing: the time it had
  plan?: boolean; // editing a planned entry
}

const LENGTH = String.raw`(?:\d+(?:\.\d+)?\s*h(?:ours?|rs?)?(?:\s*\d+\s*(?:m(?:in(?:ute)?s?)?)?)?|\d+\s*(?:m(?:in(?:ute)?s?)?)?)`;
const CLOCK = String.raw`(\d{1,2})(?::(\d\d))?\s*(am|pm)?`;
const TAIL = new RegExp(String.raw`^(.+?)(\s+(?:for\s+)?(${LENGTH})(?:\s+(?:at|from)\s+${CLOCK})?)$`, "i");
const TIME_ONLY = new RegExp(String.raw`^(.+?)(\s+at\s+${CLOCK})$`, "i");
const LATER = /^(.+?)(\s+later)$/i;
const WHOLE = new RegExp(`^${LENGTH}$`, "i");
/** Task, length, then whatever is typed after it. */
export const AFTER_LENGTH = new RegExp(String.raw`^(.+?)\s+(?:for\s+)?(${LENGTH})\s+(\D.*)?$`, "i");

/** "30m client call": the length may come first, but only with its unit, so "5 things to fix" stays a task. */
export function lengthFirst(text: string) {
  const match = text.match(/^(\d+\s*[mh]\S*)\s+(.+)$/i);
  return match && WHOLE.test(match[1]) ? { length: match[1], task: match[2] } : null;
}

export function minutes(text: string) {
  const hours = text.match(/([\d.]+)\s*h\D*(\d+)?/i);
  return Math.round(hours ? Number(hours[1]) * 60 + Number(hours[2] ?? 0) : parseInt(text));
}
export const length = (min: number) => (min < 1 ? "<1m" : min < 60 ? `${min}m` : `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`);
// The Timer writes times the way the clock setting does.
const is24 = () => get("clock")?.startsWith("24") ?? false;
export function clock(time: number) {
  const date = new Date(time), hour = date.getHours();
  if (is24()) return `${String(hour).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")}${hour < 12 ? "am" : "pm"}`;
}

// Always the same day. Without am or pm, the hour nearest to now (or to the old time),
// except "09:05", and with the 24-hour clock "10:15" too, which are exact.
function readClock(hours: string, mins: string | undefined, half: string | undefined, near: number) {
  const hour = Number(hours), minute = Number(mins ?? 0);
  if (hour > 23 || minute > 59 || (half && (hour < 1 || hour > 12))) return null;
  const options = half ? [(hour % 12) + (/p/i.test(half) ? 12 : 0)] : hour && hour <= 12 && !(mins && hours.length === 2 && (hours[0] === "0" || is24())) ? [hour % 12, (hour % 12) + 12] : [hour];
  return options.map((option) => new Date(near).setHours(option, minute, 0, 0)).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
}

export function parse(raw: string, { now = Date.now(), ref, plan = false }: Context = {}): Parsed {
  const text = raw.trim(), lead = raw.length - raw.trimStart().length, near = ref ?? now;
  const canPlan = ref === undefined || plan;
  const bad = (reason: string): Parsed => ({ task: text, bad: reason });
  let task = text, min: number | undefined, at: number | undefined, mark: Parsed["mark"];

  if (WHOLE.test(text)) return bad("Add what you work on, like write report 25m");
  const later = canPlan && text.match(LATER);
  if (later) {
    const inner = parse(raw.slice(0, lead + later[1].length), { now, ref, plan: true });
    if (inner.bad) return inner;
    const from = inner.mark && inner.mark[0] > lead ? inner.mark[0] : lead + later[1].length;
    return { task: inner.task, min: inner.min, plan: true, at: null, mark: [from, lead + text.length] };
  }

  const tail = text.match(TAIL);
  if (tail && !/\s(?:at|from)$/i.test(tail[1])) {
    task = tail[1];
    min = minutes(tail[3]);
    mark = [lead + task.length, lead + text.length];
    if (tail[4]) {
      const time = readClock(tail[4], tail[5], tail[6], near);
      if (time === null) return bad("That start time does not exist");
      at = time;
    }
  } else {
    const timed = canPlan && text.match(TIME_ONLY);
    if (timed) {
      const time = readClock(timed[3], timed[4], timed[5], near);
      if (time === null) return bad("That start time does not exist");
      at = time;
      task = timed[1];
      mark = [lead + task.length, lead + text.length];
    }
    const first = lengthFirst(task);
    if (first) {
      min = minutes(first.length);
      task = first.task;
      mark ??= [lead, lead + first.length.length];
    }
  }

  if (min !== undefined && !(min > 0 && min <= 1440)) return bad("Use between 1m and 24h");
  if (plan) return { task, min, mark, plan: true, at: at ?? null };
  if (ref !== undefined) return at !== undefined && at > now ? bad("That time has not come yet") : { task, min, mark, at: at ?? ref };
  if (at !== undefined && at > now) return { task, min, mark, plan: true, at };
  if (at !== undefined && !min) return bad(`That has passed. Add how long, like 30m at ${clock(at)}`);
  return { task, min, mark, past: at !== undefined, at: at ?? (min ? now - min * MINUTE : undefined) };
}

/** What saving the line would do, in a few words. */
export function describe({ task, min, at, plan, past, bad }: Parsed, editing = false) {
  if (bad) return bad;
  if (!task) return "";
  const span = min && at ? `${clock(at)} to ${clock(at + min * MINUTE)}` : "";
  if (plan) return `Plan ${min ? length(min) + ", " : ""}${span || (at ? clock(at) : "any time")}`;
  if (editing) return min ? `${length(min)}, ${span}` : "Add how long, like 30m";
  if (past) return `Log ${length(min!)}, ${span}`;
  return min ? `Start ${length(min)}, or log ${span}` : "Start with no limit";
}
