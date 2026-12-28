// Everything ntab keeps, all in this browser. A backup holds exactly these keys.
export const KEYS = ["sites", "engine", "engines", "opened", "spot", "theme", "photo", "note", "notes", "name", "emoji", "timer", "clock"] as const;
export type Kept = (typeof KEYS)[number];
export type Key = Kept | "comic" | "greeting" | "changed" | "synced"; // caches, and what sync needs

export const get = (key: Key) => { try { return localStorage.getItem(key); } catch { return null; } };
/** Saves without noting a change. Only for sync; everything else uses set and remove. */
export const write = (key: Key, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); return true; } catch { return false; }
};

/** Called after every change made here. */
export const watchers: (() => void)[] = [];
function change(key: Key, value: string | null) {
  if (get(key) === value) return true;
  if (!write(key, value)) return false;
  if ((KEYS as readonly string[]).includes(key)) {
    write("changed", JSON.stringify({ ...changes(), [key]: Date.now() }));
    watchers.forEach((watcher) => watcher());
  }
  return true;
}
export const set = (key: Key, value: string) => change(key, value);
export const remove = (key: Key) => change(key, null);

export function getJson(key: Key): unknown {
  try { return JSON.parse(get(key) ?? "null"); } catch { return null; }
}
/** When each part was last changed, so that sync can tell which copy is newer. */
export function changes(): Partial<Record<Kept, number>> {
  const saved = getJson("changed");
  return saved && typeof saved === "object" ? Object.fromEntries(Object.entries(saved).filter(([, time]) => typeof time === "number")) : {};
}
// [name, address] pairs, the shape of both tiles and custom engines.
export type Pair = [name: string, url: string];
export const isPair = (item: unknown): item is Pair => Array.isArray(item) && item.length === 2 && item.every((part) => typeof part === "string" && part);
