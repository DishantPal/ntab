// Starts every part of the page. Built into the page itself, so nothing else has to load first.
import { showTheme } from "./background.ts";
import { $, $$ } from "./dom.ts";
import { showClock, showGreeting, startGreeting } from "./greeting.ts";
import { reloadNote } from "./notes.ts";
import { showEngines, startSearch } from "./search.ts";
import { openSettings, startSettings } from "./settings.ts";
import { startShortcuts } from "./shortcuts.ts";
import { lastSpot, showSpot, startSpot } from "./spot.ts";
import { get, type Key } from "./storage.ts";
import { reloadSites, startTiles } from "./tiles.ts";
import { startTimer, store } from "./timer.ts";

// Shows saved data again: one part, or all of it.
function refresh(key?: Key | null) {
  if (!key || key === "sites") reloadSites();
  if (!key || key === "engine" || key === "engines") showEngines();
  if (!key || key === "theme" || key === "photo") showTheme();
  if (!key || key === "name") showGreeting();
  if (!key || key === "clock") showClock();
  if (!key || key === "timer" || key === "clock") store.reload();
  if (!key || key === "note") reloadNote();
}

showTheme();
startSearch();
startTiles();
startGreeting();
startTimer();
startSettings(() => { refresh(); showSpot(startSpot()); });
startShortcuts();
showSpot(lastSpot() ?? startSpot());

for (const button of $$(".close")) button.onclick = () => button.closest("dialog")!.close();
$("#zoom").onclick = () => $<HTMLDialogElement>("#zoom").close();
addEventListener("storage", ({ key }) => refresh(key as Key | null)); // another tab changed something
// A tab can stay open all day.
document.addEventListener("visibilitychange", () => { if (!document.hidden) { showGreeting(); showClock(); store.reload(); } });

if (get("name") === null) openSettings(true);
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
