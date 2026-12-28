// Shows what ntab has stored in this browser: how much of each thing, never what it says.
import { $, make } from "../dom.ts";
import { get, getJson, KEYS, type Key } from "../storage.ts";
import { clean } from "../timer/store.ts";

const count = (number: number, one: string, many = one + "s") => `${number} ${number === 1 ? one : many}`;
const items = (key: Key) => { const saved = getJson(key); return Array.isArray(saved) ? saved.length : 0; };
const size = (keys: readonly Key[]) => keys.reduce((sum, key) => sum + new Blob([get(key) ?? ""]).size, 0);
const weight = (bytes: number) => (bytes < 1000 ? count(bytes, "byte") : bytes < 1e6 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

const { log, plan, run } = clean(getJson("timer"));
const timer = [log.length && `${log.length} logged`, plan.length && `${plan.length} planned`, run && "1 running"].filter(Boolean).join(", ");
const rows = [
  ["Your name", get("name") ? "Saved" : ""],
  ["Your sites", items("sites") ? count(items("sites"), "site") : ""],
  ["Your search engines", items("engines") ? count(items("engines"), "engine") : ""],
  ["Addresses you typed", items("opened") ? count(items("opened"), "address", "addresses") : ""],
  ["Your notes", get("note") || get("notes") ? weight(size(["note", "notes"])) : ""],
  ["Your timer", timer],
  ["Your photo", get("photo") ? weight(size(["photo"])) : ""],
].filter(([, amount]) => amount);

const total = size([...KEYS, "comic", "greeting", "changed", "synced"]);
$(".holds dl").append(...(rows.length ? [...rows, ["Everything, with settings", weight(total)]] : [["Nothing of yours", total ? `Only ${weight(total)} of settings` : "0 bytes"]])
  .map(([name, amount]) => make("div", {}, make("dt", {}, name), make("dd", {}, amount))));
$(".holds").hidden = false;
