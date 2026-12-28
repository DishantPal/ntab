import { showChoices } from "./background.ts";
import { download, restore } from "./backup.ts";
import { $ } from "./dom.ts";
import { showClock, showGreeting } from "./greeting.ts";
import { showSpot, startSpot, type Spot } from "./spot.ts";
import { get, set } from "./storage.ts";
import { toast } from "./undo.ts";

const dialog = $<HTMLDialogElement>("#settings"), user = $<HTMLInputElement>("#user"), start = $<HTMLSelectElement>("#start");
const clock = $<HTMLInputElement>("#clock-on"), file = $<HTMLInputElement>("#backup"), error = $("#settings > .error");

// The first visit asks for a name and the defaults; the gear shows the same form with everything else.
export function openSettings(first = false) {
  $("#title").textContent = first ? "Welcome" : "Settings";
  $("#ready").textContent = first ? "Start" : "Done";
  $("#looks").hidden = $("#clock-row").hidden = $("#download").hidden = first;
  user.value = get("name") ?? "";
  start.value = startSpot();
  clock.checked = get("clock") === "on";
  error.textContent = "";
  if (!first) showChoices();
  dialog.showModal();
}

/** refresh: shows everything again after a restore or its undo. */
export function startSettings(refresh: () => void) {
  user.oninput = () => { set("name", user.value.trim()); showGreeting(); };
  user.onkeydown = (event) => { if (event.key === "Enter") dialog.close(); };
  start.onchange = () => { set("spot", start.value); showSpot(start.value as Spot); };
  clock.onchange = () => { set("clock", clock.checked ? "on" : "off"); showClock(); };
  dialog.onclose = () => { if (get("name") === null) set("name", ""); }; // asked once, also when left empty
  $("#gear").onclick = () => openSettings();
  $("#download").onclick = download;
  $("#restore").onclick = () => file.click();
  file.onchange = async () => {
    const picked = file.files?.[0];
    file.value = "";
    if (!picked) return;
    try {
      const back = restore(await picked.text());
      dialog.close();
      refresh();
      toast("Backup restored", () => { back(); refresh(); });
    } catch (problem) {
      error.textContent = (problem as Error).message;
    }
  };
}
