// Everything in one file, to keep safe or to move to another browser.
import { make } from "./dom.ts";
import { engineUrl } from "./engines.ts";
import { parseUrl } from "./address.ts";
import { get, isPair, KEYS, remove, set, type Key } from "./storage.ts";
import { clean, noteChanges } from "./timer/store.ts";

type Data = Partial<Record<Key, string>>;
const current = (): Data => Object.fromEntries(KEYS.map((key) => [key, get(key)]).filter(([, value]) => value !== null));

export function download() {
  const today = new Date().toLocaleDateString("sv"); // 2026-12-31
  const file = new Blob([JSON.stringify({ app: "ntab", version: 1, saved: today, data: current() }, null, 1)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  make("a", { href: url, download: `ntab-backup-${today}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Replaces everything here with the file. Returns a way back. Throws, with nothing changed, when that is not possible. */
export function restore(text: string) {
  const data = read(text), before = current();
  // Entries that go away here are noted as deleted, or sync would bring them back.
  const timer = (next?: string) => JSON.stringify(noteChanges(clean(JSON.parse(get("timer") ?? "null")), clean(JSON.parse(next ?? "null"))));
  const put = (next: Data) => {
    for (const key of KEYS) if (next[key] === undefined && key !== "timer") remove(key);
    return KEYS.every((key) => (key === "timer" ? set(key, timer(next[key])) : next[key] === undefined || set(key, next[key])));
  };
  if (!put(data)) {
    put(before);
    throw new Error("Not restored. This browser does not have enough storage.");
  }
  return () => { put(before); };
}

// A file can come from anyone, so only known parts in the right shape get in.
export function read(text: string): Data {
  const wrong = new Error("That is not an ntab backup.");
  let file;
  try { file = JSON.parse(text); } catch { throw wrong; }
  if (file?.app !== "ntab" || typeof file.data !== "object" || !file.data) throw wrong;
  if (file.version !== 1) throw new Error("That backup is from a newer ntab. Refresh this page and try again.");
  const json = (value: string) => { try { return JSON.parse(value); } catch { return null; } };
  const list = (value: string, fits: (item: any) => unknown) => { const items = json(value); return Array.isArray(items) ? JSON.stringify(items.filter(fits)) : undefined; };
  const checks: Record<(typeof KEYS)[number], (value: string) => string | undefined> = {
    sites: (value) => list(value, (item) => isPair(item) && parseUrl(item[1])),
    engines: (value) => list(value, (item) => isPair(item) && engineUrl(item[1])),
    opened: (value) => list(value, (item) => typeof item === "string" && parseUrl(item)),
    emoji: (value) => list(value, (item) => typeof item === "string"),
    timer: (value) => JSON.stringify(clean(json(value))),
    photo: (value) => (/^data:image\/[a-z]+;base64,[\w+/=]+$/.test(value) ? value : undefined),
    note: cleanNote,
    notes: (value) => value, engine: (value) => value, spot: (value) => value, theme: (value) => value, clock: (value) => value,
    name: (value) => value.slice(0, 40),
  };
  const data: Data = {};
  for (const key of KEYS) {
    const value = file.data[key], checked = typeof value === "string" ? checks[key](value) : undefined;
    if (checked !== undefined) data[key] = checked;
  }
  data.name ??= ""; // so the welcome form does not come back
  return data;
}

// The note is shown as HTML before the editor loads, so anything that could run is taken out.
const TAGS = "P,BR,HR,H1,H2,H3,H4,H5,H6,STRONG,B,EM,I,S,U,CODE,PRE,BLOCKQUOTE,UL,OL,LI,LABEL,INPUT,SPAN,DIV,A";
export function cleanNote(html: string) {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const known = new Set(TAGS.split(","));
  for (const el of body.querySelectorAll("*")) {
    if (!known.has(el.tagName)) { el.remove(); continue; }
    for (const { name, value } of [...el.attributes]) {
      const safe = ["data-type", "data-checked", "data-name", "class", "start", "checked"].includes(name) || (name === "type" && value === "checkbox") || (name === "href" && /^(https?:|mailto:)/i.test(value));
      if (!safe) el.removeAttribute(name);
    }
    if (el.tagName === "A") { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener noreferrer"); }
  }
  return body.innerHTML;
}
