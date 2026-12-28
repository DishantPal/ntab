// The timer's data. Several ntab tabs can be open, so every change starts from what is saved, not from memory.
import { getJson, set } from "../storage.ts";
import { MINUTE } from "./parse.ts";

// t: when it was last changed, for sync.
export interface Entry { id: string; task: string; min: number; at: number; t?: number }
export interface Planned { id: string; task: string; min: number; at: number | null; t?: number } // min 0: no length given
export interface Run { id: string; task: string; min: number | null; at: number }
export interface State {
  log: Entry[];
  plan: Planned[];
  run: Run | null;
  runT: number; // when run last changed
  gone: Record<string, number>; // deleted entries and when, so that sync does not bring them back
}

// Starts with the time, so sorting by id is the order in which things were added.
export const newId = () => `${Date.now().toString(36)}-${crypto.randomUUID()}`;

// Saved data can come from a backup file, so anything that does not fit is dropped.
export function clean(saved: unknown): State {
  const { log, plan, run, runT, gone } = (saved ?? {}) as Record<string, unknown>;
  const time = (value: unknown) => Number.isFinite(value) && Math.abs(value as number) < 8.64e15;
  const base = (item: any) => item && typeof item.id === "string" && typeof item.task === "string" && item.task !== "";
  const mins = (value: unknown) => Number.isFinite(value) && (value as number) >= 0;
  const list = (value: unknown) => (Array.isArray(value) ? value : []);
  return {
    log: list(log).filter((item) => base(item) && mins(item.min) && time(item.at)),
    plan: list(plan).filter((item) => base(item) && mins(item.min) && (item.at === null || time(item.at))),
    run: base(run) && time((run as Run).at) && ((run as Run).min === null || mins((run as Run).min)) ? (run as Run) : null,
    runT: time(runT) ? (runT as number) : 0,
    gone: gone && typeof gone === "object" ? Object.fromEntries(Object.entries(gone).filter(([, when]) => time(when))) : {},
  };
}

const REMEMBER = 90 * 864e5;
type Any = Entry | Planned;
const all = (state: State): Any[] => [...state.log, ...state.plan];
const same = (a: Any, b: Any) => a.task === b.task && a.min === b.min && a.at === b.at;

/** Notes on `next` what was added, changed or deleted since `before`. */
export function noteChanges(before: State, next: State, now = Date.now()): State {
  const gone: State["gone"] = { ...before.gone }, old = new Map(all(before).map((entry) => [entry.id, entry]));
  const note = <T extends Any>(entry: T): T => { const was = old.get(entry.id); return was && same(was, entry) ? { ...entry, t: was.t } : { ...entry, t: now }; };
  for (const { id } of all(before)) gone[id] = now;
  for (const { id } of all(next)) delete gone[id];
  return {
    log: next.log.map(note), plan: next.plan.map(note), run: next.run,
    runT: JSON.stringify(before.run) === JSON.stringify(next.run) ? before.runT : now,
    gone: Object.fromEntries(Object.entries(gone).filter(([, when]) => when > now - REMEMBER)),
  };
}

/** Joins two copies. The order of the two does not matter, and joining again changes nothing. */
export function merge(a: State, b: State): State {
  const ids = [...new Set([...Object.keys(a.gone), ...Object.keys(b.gone)])].sort();
  const gone: State["gone"] = Object.fromEntries(ids.map((id) => [id, Math.max(a.gone[id] ?? 0, b.gone[id] ?? 0)]));
  const newer = (x: Any, y: Any) => ((x.t ?? 0) - (y.t ?? 0) || (JSON.stringify(x) > JSON.stringify(y) ? 1 : -1)) > 0 ? x : y;
  const join = <T extends Any>(one: T[], two: T[]): T[] => {
    const found = new Map<string, T>();
    for (const entry of [...one, ...two]) found.set(entry.id, found.has(entry.id) ? (newer(found.get(entry.id)!, entry) as T) : entry);
    return [...found.values()].filter(({ id, t }) => !(gone[id] >= (t ?? 0))).sort((x, y) => (x.id < y.id ? -1 : 1));
  };
  const aLast = a.runT === b.runT ? JSON.stringify(a.run) > JSON.stringify(b.run) : a.runT > b.runT;
  const [last, first] = aLast ? [a, b] : [b, a];
  const merged: State = { log: join(a.log, b.log), plan: join(a.plan, b.plan), run: last.run, runT: last.runT, gone };
  for (const { id } of all(merged)) delete gone[id];
  // Both copies had their own timer running: the newer goes on, the other is logged up to then.
  const lost = first.run;
  if (lost && last.run && lost.id !== last.run.id && !gone[lost.id] && !merged.log.some(({ id }) => id === lost.id)) {
    const draft = { ...merged, run: lost };
    end(draft, Math.max(lost.at, last.run.at));
    merged.log = draft.log.map((entry) => (entry.id === lost.id ? { ...entry, t: last.runT } : entry)).sort((x, y) => (x.id < y.id ? -1 : 1));
  }
  return merged;
}

export function createStore() {
  let state = clean(getJson("timer"));
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  const store = {
    get state() { return state; },
    listen: (listener: () => void) => { listeners.add(listener); },
    reload() { state = clean(getJson("timer")); tell(); },
    /** Returns false when the browser could not save; nothing changes then. */
    update(change: (draft: State) => void) {
      const before = clean(getJson("timer")), draft = clean(getJson("timer"));
      change(draft);
      const next = noteChanges(before, draft), saved = set("timer", JSON.stringify(next));
      if (saved) state = next;
      tell();
      return saved;
    },
    add: (kind: "log" | "plan", entry: Entry | Planned) => store.update((draft) => { draft[kind] = [...(draft[kind] as Planned[]).filter(({ id }) => id !== entry.id), entry] as any; }),
    remove: (kind: "log" | "plan", ids: string[]) => store.update((draft) => { draft[kind] = (draft[kind] as Planned[]).filter(({ id }) => !ids.includes(id)) as any; }),
    /** Starting a new one stops and logs the one before. */
    start: (task: string, min: number | null, planned?: string) => store.update((draft) => {
      end(draft, Date.now());
      draft.plan = draft.plan.filter(({ id }) => id !== planned);
      draft.run = { id: newId(), task, min, at: Date.now() };
    }),
    stop: () => store.update((draft) => end(draft, Date.now())),
    /** Logs a countdown that has run out. The log keeps the run's id, so two tabs doing this at once still give one entry. */
    finish: () => store.update((draft) => { if (left(draft.run) <= 0) end(draft, Date.now()); }),
  };
  return store;
}
export type Store = ReturnType<typeof createStore>;

/** Milliseconds until a countdown ends; Infinity without a limit. */
export const left = (run: Run | null, now = Date.now()) => (run?.min ? run.at + run.min * MINUTE - now : Infinity);

function end(draft: State, now: number) {
  const { run } = draft;
  if (!run) return;
  const spent = Math.max(0, Math.round((now - run.at) / MINUTE)), min = Math.min(spent, run.min ?? Infinity);
  draft.log = [...draft.log.filter(({ id }) => id !== run.id), { id: run.id, task: run.task, min, at: run.at }];
  draft.run = null;
}
