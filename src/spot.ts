// The spot under the tiles: one thing at a time.
import { showComic } from "./comic.ts";
import { $, $$ } from "./dom.ts";
import { showNotes } from "./notes.ts";
import { get } from "./storage.ts";
import { showTimer } from "./timer.ts";

export type Spot = "comic" | "notes" | "timer" | "off";
const isSpot = (name: unknown): name is Spot => ["comic", "notes", "timer", "off"].includes(name as string);
const panel = $("#panel"), tabs = $$<HTMLButtonElement>("#tabs button");
let showing: Spot;

/** What a new tab opens with. */
export const startSpot = (): Spot => { const saved = get("spot"); return isSpot(saved) ? saved : "comic"; };
// Kept per tab: a refresh stays where you were, a new tab opens with the default.
export function lastSpot(): Spot | null {
  try { const last = sessionStorage.getItem("showing"); return isSpot(last) ? last : null; } catch { return null; }
}

export function showSpot(name: Spot, focus = false) {
  showing = name;
  try { sessionStorage.setItem("showing", name); } catch {}
  $("#spot .error").textContent = "";
  for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.show === name));
  if (name === "comic") showComic(panel, () => showing === "comic");
  else if (name === "notes") showNotes(panel, () => focus && showing === "notes");
  else if (name === "timer") showTimer(panel, () => focus && showing === "timer");
  else panel.replaceChildren();
}
for (const tab of tabs) tab.onclick = () => showSpot(tab.dataset.show as Spot, true);
