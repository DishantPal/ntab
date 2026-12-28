// The About page is a small ntab: the same search bar, timer line, notes editor and comic. Nothing tried here is saved.
import type { Editor } from "@tiptap/core";
import { showComic } from "../comic.ts";
import { $, $$, make } from "../dom.ts";
import { ENGINES, SITES } from "../engines.ts";
import { suggest, type Row } from "../omni.ts";
import { PHOTOS, photoUrl } from "../photos.ts";
import { clock, describe, length, MINUTE, parse, type Parsed } from "../timer/parse.ts";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const goTo = (id: string) => $(id).scrollIntoView({ block: "center" });

// --- Timer ---
interface Item { task: string; min: number; at: number | null; plan: boolean }
const line = $<HTMLInputElement>("#line"), view = $(".typed div"), says = $("#says"), examples = $$<HTMLButtonElement>(".chips button");
const running = $("#run"), title = document.title;
let items: Item[] = [], run: { task: string; min?: number; at: number } | null = null, typing = 0, tick = 0;

function showLine() {
  const text = line.value, read = parse(text), [from, to] = read.mark ?? [text.length, text.length];
  view.replaceChildren(text.slice(0, from), make("b", {}, text.slice(from, to)), text.slice(to));
  view.scrollLeft = line.scrollLeft;
  says.textContent = text.trim() ? describe(read) : "Try: write report 25m";
}
function showItems() {
  $("#empty").hidden = !!items.length || !!run;
  $("#entries").replaceChildren(...[true, false].flatMap((plan) => {
    const some = items.filter((item) => item.plan === plan), total = some.reduce((sum, { min }) => sum + min, 0);
    if (!some.length) return [];
    return [make("h3", {}, (plan ? "Planned" : "Today") + (total ? `, ${length(total)}` : "")), ...some.map((item) => make("div", { className: "entry" },
      make("time", {}, item.at ? clock(item.at) : "any time"), make("span", {}, item.task), make("em", {}, item.min || !item.plan ? length(item.min) : ""),
      make("button", { ariaLabel: "Delete " + item.task, onclick: () => { items = items.filter((other) => other !== item); showItems(); } }, "×")))];
  }));
}
// Like in ntab, the time also shows in the browser tab.
function showRun() {
  clearTimeout(tick);
  running.hidden = !run;
  document.title = title;
  if (!run) return;
  const past = Date.now() - run.at, left = run.min ? run.min * MINUTE - past : past;
  if (left <= 0) return stopRun();
  const seconds = run.min ? Math.ceil(left / 1000) : Math.floor(left / 1000);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  running.querySelector("b")!.textContent = time;
  running.querySelector("span")!.textContent = run.task;
  document.title = `${time} ${run.task}`;
  tick = setTimeout(showRun, 1000);
}
function stopRun() {
  if (run) items.push({ task: run.task, min: Math.min(Math.round((Date.now() - run.at) / MINUTE), run.min ?? Infinity), at: run.at, plan: false });
  run = null;
  showRun();
  showItems();
}
function enter({ task, min, at, plan, past, bad }: Parsed) {
  if (bad || !task) return false;
  if (plan || past) items.push({ task, min: min ?? 0, at: at ?? null, plan: !!plan });
  else { stopRun(); run = { task, min, at: Date.now() }; showRun(); }
  showItems();
  return true;
}
const stopTyping = () => { clearTimeout(typing); typing = -1; };
line.oninput = line.onscroll = showLine;
line.onfocus = stopTyping;
$(".typed").onsubmit = (event) => {
  event.preventDefault();
  stopTyping();
  if (enter(parse(line.value))) line.value = "";
  showLine();
};
running.querySelector("button")!.onclick = stopRun;
for (const button of examples) button.onclick = () => { stopTyping(); line.value = button.textContent!; line.focus(); showLine(); };
showLine();
// Types the first example once, when the line comes into sight.
if (!calm) {
  const text = line.value;
  const type = (letters: number) => {
    if (typing === -1) return;
    line.value = text.slice(0, letters);
    showLine();
    if (letters < text.length) typing = setTimeout(type, 60, letters + 1);
  };
  const seen = new IntersectionObserver(([{ isIntersecting }]) => { if (isIntersecting) { seen.disconnect(); type(1); } }, { threshold: 0.6 });
  seen.observe($(".typed"));
}

// --- Notes: the editor is big, so it loads only when someone wants to write ---
const box = $("#note"), FILE = "./notes.js";
let editor: Promise<Editor> | null = null;
const loadEditor = () => (editor ??= import(FILE).then(({ startNotes }: typeof import("../notes/editor.ts")) => {
  const html = box.firstElementChild!.innerHTML;
  box.replaceChildren();
  return startNotes({ element: box, html, markdown: "", save() {} });
}).catch((problem) => { editor = null; throw problem; }));
async function write() {
  try { (await loadEditor()).commands.focus("end", { scrollIntoView: false }); } catch {} // offline: the example stays
}
box.addEventListener("focusin", () => { if (!editor) write(); });
async function addNote(text: string) {
  if (editor) (await editor).commands.insertContentAt((await editor).state.doc.content.size, { type: "paragraph", content: [{ type: "text", text }] });
  else box.firstElementChild!.append(make("p", {}, text));
  goTo("#notes");
}

// --- Search ---
const input = $<HTMLInputElement>("#q"), list = $("#found"), engine = $<HTMLSelectElement>("#engine");
let rows: Row[] = [], picked = 0;
engine.append(...ENGINES.map(([name]) => make("option", { textContent: name })));
const find = () => suggest(input.value, { engine: ENGINES[engine.selectedIndex], targets: [...SITES, ...ENGINES], sites: [], opened: [] });
function mark(to: number) {
  picked = (to + rows.length) % rows.length;
  [...list.children].forEach((row, i) => row.setAttribute("aria-selected", String(i === picked)));
  const row = list.children[picked] as HTMLElement;
  if (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop - 6;
  input.setAttribute("aria-activedescendant", "found-" + picked);
}
function close() {
  list.hidden = true;
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
}
function showRows() {
  rows = find();
  if (!rows.length) return close();
  list.replaceChildren(...rows.map((row, i) => make("div", { id: "found-" + i, role: "option", onclick: () => act(row), onmousedown: (event) => event.preventDefault() }, make("b", {}, row.text), make("span", {}, row.detail ?? ""))));
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
  mark(0);
}
function act(row: Row) {
  if (row.kind === "fill") { input.value = row.fill; input.focus(); return showRows(); }
  if (row.kind === "timer" && !enter(row.entry)) return;
  if (row.kind === "go") window.open(row.url, "_blank", "noopener"); // ntab uses the same tab; here you would lose the page
  input.value = "";
  close();
  if (row.kind === "go") return;
  input.blur();
  if (row.kind === "note") addNote(row.note);
  else if (row.kind === "timer") goTo("#timer");
  else keys[row.tab[0]]();
}
$(".bar").onsubmit = (event) => { event.preventDefault(); if (list.hidden) { rows = find(); picked = 0; } if (rows[picked]) act(rows[picked]); };
input.oninput = showRows;
input.onfocus = () => { if (input.value.trim()) showRows(); };
input.onblur = close;
input.onkeydown = (event) => {
  if (event.isComposing) return;
  if (event.key === "Escape") { if (list.hidden) input.blur(); else close(); }
  else if (list.hidden) return;
  else if (event.key === "ArrowDown") mark(picked + 1);
  else if (event.key === "ArrowUp") mark(picked - 1);
  else if (event.key === "Tab" && !event.shiftKey && rows[picked].kind === "fill") act(rows[picked]);
  else return;
  event.preventDefault();
};

// --- Comic: loads when it is near, so the top of the page stays light ---
const nearComic = new IntersectionObserver(([{ isIntersecting }]) => { if (isIntersecting) { nearComic.disconnect(); showComic($("#panel"), () => true); } }, { rootMargin: "400px" });
nearComic.observe($("#panel"));
const zoom = $<HTMLDialogElement>("#zoom");
zoom.onclick = () => zoom.close();

// --- Backgrounds ---
const skies = $(".skies"), sky = $<HTMLImageElement>(".sky img");
skies.append(...PHOTOS.map(([key, name, author, id], i) => {
  const button = make("button", { onclick: () => {
    const url = i ? photoUrl(id, 1920) : "sky.webp", next = make("img", { alt: "" });
    for (const other of skies.children) other.setAttribute("aria-pressed", String(other === button));
    // The old sky stays until the new one is here.
    next.onload = () => { if (button.getAttribute("aria-pressed") === "true") { sky.src = url; $(".sky").classList.toggle("other", !!i); $("#credit").textContent = `Sky photo by ${author} on Unsplash.`; } };
    next.src = url;
  } }, make("img", { src: `bg-${key}.webp`, alt: "", loading: "lazy", width: 360, height: 450 }), make("span", {}, name));
  button.setAttribute("aria-pressed", String(!i));
  return button;
}));

// --- The same keys as in ntab ---
const keys: Record<string, () => void> = {
  s: () => { scrollTo({ top: 0 }); input.focus({ preventScroll: true }); },
  t: () => { goTo("#timer"); line.focus({ preventScroll: true }); },
  n: () => { goTo("#notes"); write(); },
  c: () => goTo("#comic"),
  e: () => { goTo("#backgrounds"); $(".skies [aria-pressed=true]").focus({ preventScroll: true }); },
};
keys["/"] = keys.s;
for (const link of $$<HTMLAnchorElement>(".tiles a")) link.onclick = (event) => { if (event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); keys[link.dataset.key!](); };
addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || (event.target as Element).closest("input, select, dialog, [contenteditable]")) return;
  const key = keys[event.key.toLowerCase()];
  if (key) { event.preventDefault(); key(); }
});
