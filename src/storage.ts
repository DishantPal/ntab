// Everything ntab keeps, all in this browser. A backup holds exactly these keys.
export const KEYS = ["sites", "engine", "engines", "opened", "spot", "theme", "photo", "note", "notes", "name", "emoji", "timer", "clock"] as const;
export type Key = (typeof KEYS)[number] | "comic" | "greeting"; // the last two are only caches

export const get = (key: Key) => { try { return localStorage.getItem(key); } catch { return null; } };
export const set = (key: Key, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
export const remove = (key: Key) => { try { localStorage.removeItem(key); } catch {} };

export function getJson(key: Key): unknown {
  try { return JSON.parse(get(key) ?? "null"); } catch { return null; }
}
// [name, address] pairs, the shape of both tiles and custom engines.
export type Pair = [name: string, url: string];
export const isPair = (item: unknown): item is Pair => Array.isArray(item) && item.length === 2 && item.every((part) => typeof part === "string" && part);
