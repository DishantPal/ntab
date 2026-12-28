// The Timer tab. Built into dist/timer.js, which the page loads only when the timer is shown.
import { make } from "../dom.ts";
import { clock, describe, length, MINUTE, parse } from "./parse.ts";
import { newId, type Entry, type Planned, type Store } from "./store.ts";
import { next } from "./suggest.ts";

const DAY = 864e5, SHOWN_DAYS = 7;
export const readout = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

interface Saved { task: string; min: number; at: number | null; plan: boolean }
interface LineOptions {
  value?: string;
  ref?: number; // editing: the time it had
  plan?: boolean; // editing a planned entry
  buttons?: HTMLButtonElement[];
  start?: (task: string, min: number | null) => void; // only the main line can start a timer
  save: (entry: Saved) => void;
  cancel?: () => void;
  typing?: (text: string) => void;
}

export function mountTimer({ element, store, toast }: { element: HTMLElement; store: Store; toast: (text: string, undo?: () => void) => void }) {
  let words: string[][] | null = null, asked = false, editing: string | null = null;
  const loadWords = () => {
    if (asked) return;
    asked = true;
    fetch("words.txt").then((response) => (response.ok ? response.text() : Promise.reject())).then((text) => {
      words = text.split("\n").map((line) => line.split(" "));
      main.refresh();
    }).catch(() => { asked = false; }); // suggestions from your own words still work
  };

  // One input with grey text ahead of the cursor, used for adding and for editing.
  function line(options: LineOptions) {
    const { ref, plan } = options;
    const typed = make("div"), input = make("input", { ariaLabel: "Task, how long, start time", autocomplete: "off", spellcheck: false, enterKeyHint: "done" });
    const message = make("p", { role: "status" }), key = make("kbd", {}, "Enter");
    const button = (text: string, hint: string | HTMLElement, onclick: () => void) => make("button", { onclick, onmousedown: (event) => event.preventDefault() }, text, typeof hint === "string" ? make("kbd", {}, hint) : hint);
    const complete = button("Complete", "Tab", take), start = button("Start", "Enter", begin), save = button("Save", key, submit);
    input.setAttribute("aria-autocomplete", "inline");
    input.setAttribute("autocapitalize", "off");
    const root = make("div", { className: "line" },
      make("div", { className: "typed" }, make("div", { className: "view", ariaHidden: "true" }, typed), input),
      make("div", { className: "bar" }, message, complete, ...(options.start ? [start] : []), save, ...(options.buttons ?? [])));
    let pick = 0, moved = false, ghost = "", ahead = next("", { state: store.state }), read = parse("");

    function refresh() {
      const text = input.value;
      read = parse(text, { ref, plan });
      ahead = next(text, { state: store.state, words, ref, plan });
      const count = ahead.options.length;
      pick = count ? (pick + count) % count : 0;
      ghost = ahead.idle && !moved ? "" : (ahead.options[pick] ?? "").slice(ahead.typed.length);
      const [from, to] = read.mark ?? [text.length, text.length];
      typed.replaceChildren(text.slice(0, from), make("b", {}, text.slice(from, to)), text.slice(to), make("i", {}, ghost));
      input.placeholder = ref || ghost ? "" : "write report 25m, call 1h at 6pm" + (innerWidth > 600 ? ", email" : "");
      message.textContent = text.trim() ? describe(read, !!ref && !plan) : "";
      const unusable = !text.trim() || !!read.bad;
      complete.hidden = !ghost;
      start.hidden = unusable || !!read.past || !!read.plan;
      save.hidden = unusable || (!!ref && !read.min && !read.plan);
      save.firstChild!.textContent = !options.start ? "Save" : read.plan ? "Plan it" : "Log it";
      key.textContent = !options.start || read.past || read.plan ? "Enter" : "Shift Enter";
      options.typing?.(text);
      follow();
    }
    const follow = () => { typed.style.translate = `${-input.scrollLeft}px`; };
    function put(text: string) {
      input.value = text;
      pick = 0;
      moved = false;
      input.focus();
      input.setSelectionRange(text.length, text.length);
      input.scrollLeft = 1e6;
      refresh();
    }
    function take() {
      if (ghost) put(input.value.slice(0, input.value.length - ahead.typed.length) + ahead.options[pick] + ahead.space);
    }
    function turn(by: number) {
      if (!ahead.options.length) return;
      pick = ahead.idle && !moved ? (by > 0 ? 0 : -1) : pick + by;
      moved = true;
      refresh();
    }
    function begin() {
      const { task, min, bad } = read;
      if (!task || bad) return;
      put("");
      options.start!(task, min ?? null);
    }
    function submit() {
      const { task, min, at, bad, plan: planned = false } = read;
      if (!task || bad) return;
      if (!min && !planned) { // a log needs a length: fill in the likely one, and the next press saves
        const [usual] = next(task + " ", { state: store.state }).options;
        return put(`${input.value.trimEnd()} ${/^\d/.test(usual ?? "") ? usual : "30m"}`);
      }
      if (!ref) put("");
      options.save({ task, min: min ?? 0, at: at ?? null, plan: planned });
    }
    input.onfocus = loadWords;
    input.onscroll = follow;
    input.oninput = () => { pick = 0; moved = false; refresh(); };
    input.onkeydown = (event) => {
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      const atEnd = input.selectionStart === input.value.length;
      if (ghost && atEnd && ((event.key === "Tab" && !event.shiftKey) || event.key === "ArrowRight")) take();
      else if (event.key === "ArrowDown" || event.key === "ArrowUp") turn(event.key === "ArrowDown" ? 1 : -1);
      else if (event.key === "Enter") options.start && !event.shiftKey && !read.past && !read.plan ? begin() : submit();
      else if (event.key === "Escape") { if (options.cancel) options.cancel(); else if (input.value) put(""); else input.blur(); }
      else return;
      event.preventDefault();
    };
    input.value = options.value ?? "";
    refresh();
    return { root, refresh, focus: () => put(input.value) };
  }

  const full = () => toast("Not saved. Storage is full or blocked.");
  const keep = ({ plan, ...entry }: Saved, id = newId()) => {
    const saved = plan ? store.add("plan", { id, ...entry }) : store.add("log", { id, ...entry, at: entry.at! });
    if (!saved) full();
  };
  const run = make("div", { id: "run" }, make("b"), make("span"), make("button", { onclick: () => { if (!store.stop()) full(); main.focus(); } }, "Stop"));
  const list = make("div", { className: "entries" });
  const main = line({
    start: (task, min) => { if (!store.start(task, min)) full(); },
    save: (entry) => keep(entry),
    typing: (text) => list.classList.toggle("dim", !!text),
  });
  element.replaceChildren(run, main.root, list);

  function drop(kind: "log" | "plan", entries: (Entry | Planned)[], text: string) {
    editing = null;
    if (!store.remove(kind, entries.map(({ id }) => id))) return full();
    toast(text, () => { store.update((draft) => { (draft[kind] as Planned[]).push(...entries); }); });
  }
  const cut = (text: string) => (text.length > 20 ? text.slice(0, 20) + "…" : text);

  function section(title: string, kind: "log" | "plan", entries: (Entry | Planned)[], clear: string) {
    const total = entries.reduce((sum, { min }) => sum + min, 0);
    const wipe = make("button", { onclick: () => drop(kind, entries, `Cleared ${entries.length} ${entries.length > 1 ? "entries" : "entry"}`) }, clear);
    return [make("header", {}, make("h3", {}, title + (total ? ", " + length(total) : "")), wipe), ...entries.map((entry) => row(kind, entry))];
  }
  let focusLater: (() => void) | null = null;
  function row(kind: "log" | "plan", entry: Entry | Planned) {
    const { id, task, min, at } = entry, plan = kind === "plan";
    const remove = () => drop(kind, [entry], "Deleted " + cut(task));
    if (editing === id) {
      const close = () => { editing = null; draw(); main.focus(); };
      const edit = line({
        value: `${task}${min || !plan ? " " + length(min || 1) : ""}${at ? " at " + clock(at) : " later"}`,
        ref: at ?? Date.now(), plan, cancel: close,
        buttons: [make("button", { onclick: close }, "Cancel"), make("button", { onclick: remove }, "Delete")],
        save: (changed) => { editing = null; keep({ ...changed, plan }, id); main.focus(); },
      });
      focusLater = edit.focus;
      return edit.root;
    }
    const open = make("button", { className: "open", title: "Edit", onclick: () => { editing = id; draw(); } },
      make("time", {}, at ? clock(at) : "later"), make("span", {}, task), make("em", {}, plan && !min ? "" : length(min)));
    const start = make("button", { ariaLabel: "Start " + task, onclick: () => { if (!store.start(task, min || null, id)) full(); main.focus(); } }, "Start");
    return make("div", { className: "entry" }, open, ...(plan ? [start] : []), make("button", { className: "gone", ariaLabel: "Delete " + task, onclick: remove }, "×"));
  }

  function draw() {
    const { log, plan } = store.state, today = new Date().setHours(0, 0, 0, 0);
    const day = (time: number) => new Date(time).setHours(0, 0, 0, 0);
    // A plan left from another day has lost its time.
    const plans = plan.map((entry) => (entry.at && entry.at < today ? { ...entry, at: null } : entry)).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || (a.id < b.id ? -1 : 1));
    const days = Map.groupBy(log.filter(({ at }) => at > today - (SHOWN_DAYS - 1) * DAY).sort((a, b) => b.at - a.at), ({ at }) => day(at));
    const scroll = list.scrollTop;
    list.replaceChildren(
      ...(plans.length ? section("Planned", "plan", plans, "Clear plan") : []),
      ...[...days].flatMap(([time, entries]) => {
        const title = time === today ? "Today" : time === day(today - DAY / 2) ? "Yesterday" : new Date(time).toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" });
        return section(title, "log", entries, time === today ? "Clear today" : "Clear day");
      }));
    list.scrollTop = scroll;
    focusLater?.();
    focusLater = null;
    tick();
  }
  function tick() {
    const { run: now } = store.state;
    run.hidden = !now;
    if (!now) return;
    const spent = Date.now() - now.at;
    run.children[0].textContent = readout(now.min ? Math.ceil((now.min * MINUTE - spent) / 1000) * 1000 : spent);
    run.children[1].textContent = now.task;
  }
  // A change from another tab must not wipe a line that is being edited.
  store.listen(() => { if (editing === null) draw(); else tick(); main.refresh(); });
  setInterval(() => { if (element.isConnected) tick(); }, 250);
  draw();
  return { focus: () => main.focus() };
}
