import { $ } from "./dom.ts";
import { chooseEngine, focusSearch } from "./search.ts";
import { openSettings } from "./settings.ts";
import { showSpot } from "./spot.ts";
import { allSites, editSite, openSite } from "./tiles.ts";

const showKeys = () => $<HTMLDialogElement>("#keys").showModal();
// Keep the list in #keys the same.
const shortcuts: Record<string, () => void> = {
  "/": focusSearch,
  s: focusSearch,
  a: () => editSite(-1),
  e: () => openSettings(),
  n: () => showSpot("notes", true),
  c: () => showSpot("comic"),
  t: () => showSpot("timer", true),
  "?": showKeys,
};

export function startShortcuts() {
  $("#hint").onclick = showKeys;
  addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest("input, select, dialog, [contenteditable]")) return;
    const { key, shiftKey } = event;
    const run = /^[1-9]$/.test(key) ? allSites()[Number(key) - 1] && (() => openSite(Number(key) - 1))
      : shiftKey && key.toLowerCase() === "s" ? chooseEngine : shortcuts[key.toLowerCase()];
    if (!run || event.repeat) return;
    event.preventDefault();
    run();
  });
}
