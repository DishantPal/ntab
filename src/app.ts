// Starts every part of the page. Built into the page itself, so nothing else has to load first.
import { showTheme } from "./background.ts";
import { $, $$ } from "./dom.ts";
import { showClock, showGreeting, startGreeting } from "./greeting.ts";
import { reloadNote } from "./notes.ts";
import { showEngines, startSearch } from "./search.ts";
import { inExtension } from "./platform.ts";
import { openSettings, startSettings } from "./settings.ts";
import { startShortcuts } from "./shortcuts.ts";
import { lastSpot, showSpot, startSpot } from "./spot.ts";
import { get, type Key } from "./storage.ts";
import { keepInSync } from "./sync/extension.ts";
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

// Never over someone who is already typing; the next new tab asks then.
const welcome = () => { if (get("name") === null && !document.querySelector("dialog[open]") && !$<HTMLInputElement>("#q").value) openSettings(true); };
if (inExtension) {
  const isNew = get("synced") === null;
  // After the first paint, so a new tab is never slower for it. Someone who uses the site already is not asked again.
  // A site that is slow or blocked holds the question up for 2 seconds at most.
  const late = setTimeout(welcome, 2000);
  setTimeout(() => keepInSync((changed) => {
    changed.forEach(refresh);
    if (changed.includes("name") && $("#title").textContent === "Welcome") $<HTMLDialogElement>("#settings").close(); // the site knew the answer after all
    if (isNew && changed.includes("spot")) showSpot(startSpot());
  }).then(() => { clearTimeout(late); welcome(); }));
} else welcome();
if (!inExtension && "serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
