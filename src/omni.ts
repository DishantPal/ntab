// What the search bar offers for a text. The first row is what Enter does.
import { hostOf, typedAddress } from "./address.ts";
import { BROWSER, searchUrl } from "./engines.ts";
import type { Pair } from "./storage.ts";
import { describe, parse, type Parsed } from "./timer/parse.ts";

export type Row = { text: string; detail?: string } & (
  | { kind: "go"; url: string; typed?: boolean; forget?: boolean } // typed: an address to remember
  | { kind: "fill"; fill: string }
  | { kind: "show"; tab: "notes" | "timer" }
  | { kind: "note"; note: string }
  | { kind: "timer"; entry: Parsed }
);
export interface Known { engine: Pair; targets: Pair[]; sites: Pair[]; opened: string[]; now?: number }

export const word = (name: string) => name.toLowerCase().replace(/\s+/g, "");

export function suggest(raw: string, { engine, targets, sites, opened, now }: Known): Row[] {
  const text = raw.trim();
  if (!text) return [];
  const [, name, rest] = raw.trimStart().match(/^@(\S*)(?:\s+([^]*))?$/) ?? [];
  if (name !== undefined) {
    const wanted = name.toLowerCase(), words = rest?.trim();
    if (rest === undefined) {
      const commands: [string, string][] = [["timer", "Start, log or plan"], ["note", "Add a line to Notes"], ...targets.map(([title]): [string, string] => [word(title), "Search " + title])];
      const rows = commands.filter(([command]) => command.startsWith(wanted)).map(([command, detail]): Row => ({ kind: "fill", text: "@" + command, detail, fill: `@${command} ` }));
      if (rows.length) return rows;
    } else if (wanted === "note") {
      return [words ? { kind: "note", text: "Add to Notes", detail: words, note: words } : { kind: "show", text: "Open Notes", tab: "notes" }];
    } else if (wanted === "timer") {
      if (!words) return [{ kind: "show", text: "Open Timer", tab: "timer" }];
      const entry = parse(words, { now });
      return [{ kind: "timer", text: describe(entry), detail: entry.bad ? "" : entry.task, entry }];
    } else {
      const target = targets.find(([title]) => word(title) === wanted);
      if (target) return [words ? { kind: "go", text: "Search " + target[0], detail: words, url: searchUrl(target[1], words) } : { kind: "go", text: "Open " + target[0], url: new URL(target[1]).origin }];
    }
  }
  const address = typedAddress(text);
  const first: Row = address ? { kind: "go", text: "Open", detail: text, url: address, typed: true } : { kind: "go", text: engine === BROWSER ? "Search" : "Search " + engine[0], detail: text, url: searchUrl(engine[1], text) };
  const low = text.toLowerCase();
  const starts = (name: string) => name.toLowerCase().split(/[\s./-]+/).some((part) => part.startsWith(low)) || name.toLowerCase().startsWith(low);
  const tiles = sites.filter(([title, url]) => starts(title) || starts(hostOf(url)));
  const taken = new Set([address, ...tiles.map(([, url]) => url)]);
  const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return [
    first,
    ...tiles.filter(([, url]) => url !== address).map(([title, url]): Row => ({ kind: "go", text: title, detail: hostOf(url), url })),
    ...opened.filter((url) => !taken.has(url) && short(url).toLowerCase().includes(low)).map((url): Row => ({ kind: "go", text: short(url), detail: "Opened before", url, typed: true, forget: true })),
  ].slice(0, 6);
}
