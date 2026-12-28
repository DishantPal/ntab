import { hostOf, parseUrl } from "./address.ts";
import { $, make } from "./dom.ts";
import { getJson, isPair, set, type Pair } from "./storage.ts";
import { toast } from "./undo.ts";

const STARTERS: Pair[] = [
  ["YouTube", "https://www.youtube.com"],
  ["Gmail", "https://mail.google.com"],
  ["GitHub", "https://github.com"],
  ["Reddit", "https://www.reddit.com"],
  ["Wikipedia", "https://en.wikipedia.org"],
];
const nav = $("nav"), dialog = $<HTMLDialogElement>("#site"), error = $("#site .error");
const nameInput = $<HTMLInputElement>("#name"), urlInput = $<HTMLInputElement>("#url"), position = $<HTMLSelectElement>("#position");
const DOTS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';

let sites = load(), current = -1; // current -1 = adding a new site
export const allSites = () => sites;
export const openSite = (i: number) => (nav.children[i].firstChild as HTMLElement).click();

function load(): Pair[] {
  const saved = getJson("sites");
  return Array.isArray(saved) ? saved.filter((item): item is Pair => isPair(item) && !!parseUrl(item[1])) : STARTERS;
}

function save(next: Pair[]) {
  if (!set("sites", JSON.stringify(next))) {
    error.textContent = "Could not save. Storage is full or blocked.";
    return false;
  }
  sites = next;
  show();
  return true;
}

export function reloadSites() {
  dialog.close(); // an open form may point at the wrong tile
  sites = load();
  show();
}

// Gmail does not let other pages show its /favicon.ico. This is Google's own copy.
const ICONS: Record<string, string> = { "mail.google.com": "https://ssl.gstatic.com/ui/v1/icons/mail/rfr/gmail.ico" };
// Asks the site itself, so no icon service sees the list. The letter stays if nothing loads.
function loadIcon(icon: HTMLElement, url: string) {
  const own = ICONS[new URL(url).hostname], paths = [...(own ? [own] : []), "/favicon.ico", "/apple-touch-icon.png"];
  const img = make("img", { alt: "", referrerPolicy: "no-referrer" });
  const tryNext = () => { if (paths.length) img.src = new URL(paths.shift()!, url).href; };
  img.onload = () => icon.replaceChildren(img);
  img.onerror = tryNext;
  tryNext();
}

function tile(tag: "a" | "button", letter: string, name: string) {
  const icon = make("b", { ariaHidden: "true" }, letter);
  const link = make(tag, { className: "link" }, icon, name);
  const box = make("div", { className: "tile" }, link);
  nav.append(box);
  return { box, link, icon };
}

function show() {
  nav.replaceChildren();
  sites.forEach(([name, url], i) => {
    const { box, link, icon } = tile("a", [...name][0].toUpperCase(), name);
    (link as HTMLAnchorElement).href = url;
    loadIcon(icon, url);
    box.append(make("button", { className: "pen", title: "Edit", ariaLabel: "Edit " + name, onclick: () => editSite(i), innerHTML: DOTS }));
  });
  const add = tile("button", "+", "Add site").link;
  add.classList.add("add");
  add.onclick = () => editSite(-1);
}

export function editSite(i: number) {
  current = i;
  const adding = i < 0, places = sites.length + Number(adding);
  [nameInput.value, urlInput.value] = sites[i] ?? ["", ""];
  $("#site-title").textContent = adding ? "Add site" : "Edit site";
  position.replaceChildren(...Array.from({ length: places }, (_, n) => make("option", { textContent: String(n + 1) })));
  position.selectedIndex = adding ? places - 1 : i;
  error.textContent = "";
  $("#delete").hidden = adding;
  showIcon();
  dialog.showModal();
}

// The same icon the tile will get: the site's own, or a letter.
function showIcon() {
  const url = parseUrl(urlInput.value.trim());
  const letter = [...(nameInput.value.trim() || (url ? hostOf(url) : "+"))][0].toUpperCase();
  const icon = make("b", { ariaHidden: "true" }, letter); // a new one each time, so a slow old icon cannot land here
  $("#icon").replaceChildren(icon);
  if (url && /\.|^localhost$/.test(new URL(url).hostname)) loadIcon(icon, url);
}

export function startTiles() {
  const form = $<HTMLFormElement>("#site form");
  let typing = 0;
  form.oninput = ({ target }) => { if (target !== position) { clearTimeout(typing); typing = setTimeout(showIcon, 400); } };
  form.onsubmit = (event) => {
    event.preventDefault();
    const url = parseUrl(urlInput.value.trim());
    if (!url) { error.textContent = "Enter a valid web address."; urlInput.focus(); return; }
    const entry: Pair = [nameInput.value.trim() || hostOf(url), url];
    const others = current < 0 ? sites : sites.toSpliced(current, 1);
    if (save(others.toSpliced(position.selectedIndex, 0, entry))) dialog.close();
  };
  $("#delete").onclick = () => {
    const at = current, gone = sites[at];
    if (!save(sites.toSpliced(at, 1))) return;
    dialog.close();
    toast(`Deleted ${gone[0]}`, () => save(sites.toSpliced(at, 0, gone)));
  };
  show();
}
