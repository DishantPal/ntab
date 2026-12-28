// The Notes tab. The editor itself is big, so it is loaded only when it is needed.
import type { Editor } from "@tiptap/core";
import { $, make } from "./dom.ts";
import { get, remove, set } from "./storage.ts";
import { toast } from "./undo.ts";

const box = make("div", { id: "notes" }), error = $("#spot .error");
const FILE = "./notes.js"; // built from notes/editor.ts
let editor: Promise<Editor> | null = null;

const save = (html: string) => { error.textContent = set("note", html) ? "" : "Not saved. Storage is full or blocked."; };

const loadEditor = () => (editor ??= import(FILE).then(({ startNotes }: typeof import("./notes/editor.ts")) => {
  box.replaceChildren();
  // A note from before the editor was Markdown.
  const markdown = (get("notes") ?? "").replace(/^[^\S\n]*([-*] )?\[([ x]?)\] /gim, (_, _dash, x) => `- [${x || " "}] `);
  return startNotes({ element: box, html: get("note"), markdown, save });
}));

export async function showNotes(panel: HTMLElement, focus: () => boolean) {
  // The saved note is on screen at once; the editor takes its place when it is ready.
  if (!editor) box.innerHTML = `<div class="tiptap">${get("note") ?? ""}</div>`;
  panel.replaceChildren(box);
  try {
    const ready = await loadEditor();
    if (focus()) ready.commands.focus("end");
  } catch {
    editor = null;
    error.textContent = "The notes editor could not load. Your note is safe.";
  }
}

/** Another tab, a backup or an undo changed the saved note. */
export const reloadNote = () => editor?.then((ready) => ready.commands.setContent(get("note") ?? "", { emitUpdate: false }));

export async function addToNotes(text: string) {
  try {
    if (get("note") === null && get("notes")) set("note", (await loadEditor()).getHTML());
  } catch { return toast("Not added. The notes editor could not load."); }
  const before = get("note"), kept = before === "<p></p>" ? "" : before ?? "";
  if (!set("note", kept + make("p", {}, text).outerHTML)) return toast("Not added. Storage is full or blocked.");
  reloadNote();
  toast("Added to Notes", () => {
    if (before === null) remove("note"); else set("note", before);
    reloadNote();
  });
}
