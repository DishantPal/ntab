// The timer's data. Several ntab tabs can be open, so every change starts from what is saved, not from memory.
import { getJson, set } from "../storage.ts";
import { MINUTE } from "./parse.ts";

export interface Entry { id: string; task: string; min: number; at: number }
export interface Planned { id: string; task: string; min: number; at: number | null } // min 0: no length given
export interface Run { id: string; task: string; min: number | null; at: number }
export interface State { log: Entry[]; plan: Planned[]; run: Run | null }

export const newId = (): string => crypto.randomUUID();

// Saved data can come from a backup file, so anything that does not fit is dropped.
export function clean(saved: unknown): State {
  const { log, plan, run } = (saved ?? {}) as Record<string, unknown>;
  const time = (value: unknown) => Number.isFinite(value) && Math.abs(value as number) < 8.64e15;
  const base = (item: any) => item && typeof item.id === "string" && typeof item.task === "string" && item.task !== "";
  const mins = (value: unknown) => Number.isFinite(value) && (value as number) >= 0;
  const list = (value: unknown) => (Array.isArray(value) ? value : []);
  return {
    log: list(log).filter((item) => base(item) && mins(item.min) && time(item.at)),
    plan: list(plan).filter((item) => base(item) && mins(item.min) && (item.at === null || time(item.at))),
    run: base(run) && time((run as Run).at) && ((run as Run).min === null || mins((run as Run).min)) ? (run as Run) : null,
  };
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
      const draft = clean(getJson("timer"));
      change(draft);
      const saved = set("timer", JSON.stringify(draft));
      if (saved) state = draft;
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
