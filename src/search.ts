// The search bar and the list under it.
import { $, $$, make } from "./dom.ts";
import { BROWSER, ENGINES, engineUrl, ownEngines, SITES } from "./engines.ts";
import { addToNotes } from "./notes.ts";
import { suggest, word, type Row } from "./omni.ts";
import { showSpot } from "./spot.ts";
import { get, getJson, set, type Pair } from "./storage.ts";
import { allSites } from "./tiles.ts";
import { store } from "./timer.ts";
import { clock, length } from "./timer/parse.ts";
import { newId } from "./timer/store.ts";
import { toast } from "./undo.ts";

// The one browser call the extension needs.
declare const chrome: { search: { query(options: { text: string; disposition: "CURRENT_TAB" | "NEW_TAB" }): void } };

const input = $<HTMLInputElement>("#q"), list = $("#found"), selects = $$<HTMLSelectElement>(".engine");
const dialog = $<HTMLDialogElement>("#engines"), error = $("#engines .error");
const ADD = "Add your own…";
let rows: Row[] = [], picked = 0;

// --- Engines ---
const allEngines = (): Pair[] => [...ENGINES, ...ownEngines()];
const engine = (): Pair => allEngines().find(([name]) => name === get("engine")) ?? ENGINES[0];

export function showEngines() {
  const names = allEngines().map(([name]) => name);
  for (const select of selects) {
    select.replaceChildren(...[...names, ADD].map((name) => make("option", { textContent: name })));
    select.value = engine()[0];
  }
}
function showOwn() {
  $("#own").replaceChildren(...ownEngines().map((own) => {
    const save = (next: Pair[]) => { set("engines", JSON.stringify(next)); showEngines(); showOwn(); };
    const remove = () => { save(ownEngines().filter(([name]) => name !== own[0])); };
    return make("li", {}, make("span", {}, own[0]), make("small", {}, `@${word(own[0])}`), make("button", { type: "button", className: "gone", ariaLabel: "Delete " + own[0], onclick: remove }, "×"));
  }));
}
export function chooseEngine() {
  const [select] = selects;
  select.focus();
  // Ready to type after choosing. The list hands focus back to the dropdown first, so wait for that.
  select.addEventListener("change", () => setTimeout(() => { if (!dialog.open) focusSearch(); }), { once: true });
  try { select.showPicker(); } catch {} // older browsers: the arrow keys still work
}

// --- The list ---
const opened = () => { const saved = getJson("opened"); return Array.isArray(saved) ? saved.filter((url): url is string => typeof url === "string" && /^https?:\/\//.test(url)) : []; };
const saveOpened = (urls: string[]) => set("opened", JSON.stringify(urls.slice(0, 50)));
const find = () => {
  const own = ownEngines(), names = own.map(([name]) => word(name));
  // Your own engine wins over a built-in one with the same name.
  const targets = [...own, ...[...SITES, ...ENGINES].filter((engine) => engine !== BROWSER && !names.includes(word(engine[0])))];
  return suggest(input.value, { engine: engine(), targets, sites: allSites(), opened: opened() });
};
const open = () => !list.hidden;

function mark(to: number) {
  picked = (to + rows.length) % rows.length;
  [...list.children].forEach((row, i) => row.setAttribute("aria-selected", String(i === picked)));
  list.children[picked].scrollIntoView({ block: "nearest" });
  input.setAttribute("aria-activedescendant", "found-" + picked);
}
function close() {
  list.hidden = true;
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
}
function show() {
  rows = find();
  // A plain search with nothing to add to it needs no list.
  if (!rows.length || (rows.length === 1 && !input.value.trimStart().startsWith("@"))) return close();
  list.replaceChildren(...rows.map((row, i) => {
    const line = make("div", { id: "found-" + i, role: "option", onclick: (event) => act(row, event.ctrlKey || event.metaKey), onmousedown: (event) => event.preventDefault() }, make("b", {}, row.text), make("span", {}, row.detail ?? ""));
    if (row.kind === "go" && row.forget) line.append(make("button", { type: "button", className: "gone", title: "Forget", ariaLabel: "Forget " + row.text, tabIndex: -1, onclick: (event) => { event.stopPropagation(); forget(row.url); } }, "×"));
    return line;
  }));
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
  mark(0);
}
function forget(url: string) {
  const before = opened();
  saveOpened(before.filter((other) => other !== url));
  show();
  toast("Forgotten", () => { saveOpened(before); });
}
function fill(text: string) {
  input.value = text;
  input.focus();
  show();
}

function go(url: string, newTab: boolean) {
  const words = url.startsWith("browser:") ? decodeURIComponent(url.slice(8)) : null;
  if (words !== null) chrome.search.query({ text: words, disposition: newTab ? "NEW_TAB" : "CURRENT_TAB" });
  else if (newTab) window.open(url, "_blank", "noopener");
  else location.href = url;
}
function act(row: Row, newTab = false) {
  if (row.kind === "fill") return fill(row.fill);
  if (row.kind === "go") {
    if (row.typed) saveOpened([row.url, ...opened().filter((url) => url !== row.url)]);
    if (newTab) { input.value = ""; close(); }
    return go(row.url, newTab);
  }
  if (row.kind === "timer" && (row.entry.bad || !row.entry.task)) return;
  input.value = "";
  close();
  if (row.kind === "show") { input.blur(); showSpot(row.tab, true); }
  else if (row.kind === "note") addToNotes(row.note);
  else timer(row.entry);
}
function timer({ task, min, at, plan, past }: Extract<Row, { kind: "timer" }>["entry"]) {
  const full = "Not saved. Storage is full or blocked.";
  if (!plan && !past) return toast(store.start(task, min ?? null) ? `Started ${min ? length(min) : "with no limit"}: ${task}` : full);
  const id = newId(), kind = plan ? "plan" : "log";
  if (!store.add(kind, { id, task, min: min ?? 0, at: at ?? null })) return toast(full);
  toast(`${plan ? "Planned" : "Logged"}: ${task}${at ? ` at ${clock(at)}` : ""}`, () => { store.remove(kind, [id]); });
}

export const focusSearch = () => input.focus();

export function startSearch() {
  for (const select of selects) {
    select.onchange = () => {
      if (select.value !== ADD) { set("engine", select.value); return showEngines(); }
      showEngines();
      openEngines();
    };
  }
  const enter = (newTab: boolean) => {
    if (!open()) { rows = find(); picked = 0; }
    if (rows[picked]) act(rows[picked], newTab);
  };
  $("#search").onsubmit = (event) => { event.preventDefault(); enter(false); };
  input.oninput = show;
  input.onblur = close;
  input.onfocus = () => { if (input.value.trim()) show(); };
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    const row = rows[picked];
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) enter(true);
    else if (event.key === "Escape") { if (open()) close(); else input.blur(); }
    else if (!open()) return;
    else if (event.key === "ArrowDown") mark(picked + 1);
    else if (event.key === "ArrowUp") mark(picked - 1);
    else if (event.key === "Tab" && !event.shiftKey && row.kind === "fill") act(row);
    else if (event.key === "Delete" && event.shiftKey && row.kind === "go" && row.forget) forget(row.url);
    else return;
    event.preventDefault();
  };

  const form = $<HTMLFormElement>("#engines form"), name = $<HTMLInputElement>("#engine-name"), url = $<HTMLInputElement>("#engine-url");
  function openEngines() {
    form.reset();
    error.textContent = "";
    showOwn();
    dialog.showModal();
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    const title = name.value.trim(), address = engineUrl(url.value.trim());
    const taken = [ADD, ...ENGINES.map(([other]) => other), "note", "timer"].some((other) => word(other) === word(title));
    error.textContent = !title ? "Give it a name." : taken ? "That name is taken." : !address ? "Enter a web address with %s where the words go." : "";
    if (error.textContent) return;
    const next = [...ownEngines().filter(([other]) => word(other) !== word(title)), [title, address!] as Pair];
    if (!set("engines", JSON.stringify(next)) || !set("engine", title)) { error.textContent = "Could not save. Storage is full or blocked."; return; }
    showEngines();
    dialog.close();
    focusSearch();
  };
  showEngines();
}
