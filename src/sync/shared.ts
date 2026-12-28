// The rules both sides follow. Each part: the newer copy wins. The timer: joined entry by entry.
import { changes, get, getJson, KEYS, write, type Kept } from "../storage.ts";
import { clean, merge } from "../timer/store.ts";

// The extensions that may ask the site for its data: the one in the Chrome Web Store, and the copy from before it had that id.
export const EXTENSIONS = ["chrome-extension://jdjgnifdifnnemjelgcafoddpmldhkeg", "chrome-extension://mfcnfmkiccbjcnocmcmcmlljebmgodjl"];

// "engine" stays separate: the extension starts with the browser's own search engine.
const SHARED = KEYS.filter((key) => key !== "engine" && key !== "timer");
export type Times = Partial<Record<Kept, number>>;
export interface Pack { times: Times; data: Partial<Record<Kept, string | null>> }

/** When each shared part changed. Data from before changes were noted counts as very old, but as there. */
export function times(): Times {
  const noted = changes();
  return Object.fromEntries(SHARED.map((key) => [key, noted[key] ?? (get(key) === null ? 0 : 1)]).filter(([, time]) => time));
}
export const newerThan = (mine: Times, other: Times) => SHARED.filter((key) => (mine[key] ?? 0) > (other[key] ?? 0));

export function pack(keys: Kept[]): Pack {
  return { times: times(), data: Object.fromEntries([...keys, "timer" as const].map((key) => [key, get(key)])) };
}
/** Takes what is newer, or everything with `always`. Returns what changed. */
export function accept({ times: theirs, data }: Pack, always = false): Kept[] {
  const mine = times(), changed: Kept[] = [];
  for (const key of SHARED) {
    const value = data[key], time = theirs[key] ?? 0;
    if (value === undefined || (value !== null && typeof value !== "string") || !(always || time > (mine[key] ?? 0))) continue;
    const before = get(key);
    if (!write(key, value)) continue; // no room: ask again next time
    write("changed", JSON.stringify({ ...changes(), [key]: time }));
    if (before !== value) changed.push(key);
  }
  if (typeof data.timer === "string") {
    const joined = JSON.stringify(merge(clean(getJson("timer")), clean(parse(data.timer))));
    if (joined !== get("timer") && write("timer", joined)) changed.push("timer");
  }
  return changed;
}
const parse = (text: string) => { try { return JSON.parse(text); } catch { return null; } };
