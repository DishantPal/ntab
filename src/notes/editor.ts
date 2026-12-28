// The notes editor. Built into dist/notes.js, which the page loads only when notes are shown.
import { Editor, Extension } from "@tiptap/core";
import { Emoji, emojis, type EmojiItem } from "@tiptap/extension-emoji";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { getJson, set } from "../storage.ts";

// Without fallbackImage nothing is ever fetched from an outside server.
const all = emojis.filter((item) => item.emoji).map(({ fallbackImage, ...item }) => item);
const starters = ["+1", "fire", "white_check_mark", "joy", "heart", "tada", "eyes", "rocket"];

const recent = () => {
  const saved = getJson("emoji");
  return Array.isArray(saved) ? (saved as string[]) : starters;
};
const remember = (name: string) => set("emoji", JSON.stringify([name, ...recent().filter((other) => other !== name)].slice(0, 8)));

function findEmoji({ query, editor }: { query: string; editor: Editor }) {
  const usable = all.filter(editor.storage.emoji.isSupported); // no empty boxes for emoji this computer lacks
  const word = query.toLowerCase(), used = recent();
  const isRecent = (item: EmojiItem) => used.findIndex((name) => name === item.name || item.shortcodes.includes(name));
  if (!word) return usable.filter((item) => isRecent(item) >= 0).sort((a, b) => isRecent(a) - isRecent(b));
  // Recent ones first, then exact names, names that start like this, and tags.
  const rank = (item: EmojiItem) =>
    !item.shortcodes.concat(item.tags).some((name) => name.startsWith(word)) ? 9
    : isRecent(item) >= 0 ? 0
    : item.shortcodes.includes(word) ? 1
    : item.shortcodes.some((name) => name.startsWith(word)) ? 2 : 3;
  return usable.map((item) => [rank(item), item] as const).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).slice(0, 8).map(([, item]) => item);
}

// The list under ":".
function emojiMenu() {
  const menu = Object.assign(document.createElement("div"), { id: "menu", role: "listbox", ariaLabel: "Emoji" });
  let props: any, picked = 0, unmount: (() => void) | undefined;
  const mark = (i: number) => {
    picked = (i + props.items.length) % props.items.length;
    [...menu.children].forEach((row, n) => row.setAttribute("aria-selected", String(n === picked)));
  };
  const update = (next: any) => {
    props = next;
    menu.hidden = !props.items.length;
    menu.replaceChildren(...props.items.map((item: EmojiItem) => {
      const row = Object.assign(document.createElement("div"), { role: "option" });
      row.append(Object.assign(document.createElement("span"), { textContent: item.emoji! }), "  " + item.shortcodes[0]);
      row.onmousedown = (event) => { event.preventDefault(); props.command(item); };
      return row;
    }));
    if (props.items.length) mark(0);
  };
  return {
    onStart(next: any) { update(next); unmount = next.mount(menu); },
    onUpdate: update,
    onExit() { unmount?.(); },
    onKeyDown({ event }: { event: KeyboardEvent }) {
      if (!props.items.length) return false;
      if (event.key === "ArrowDown") mark(picked + 1);
      else if (event.key === "ArrowUp") mark(picked - 1);
      else if (event.key === "Enter" || event.key === "Tab") props.command(props.items[picked]);
      else return false;
      return true;
    },
  };
}

// html: what was saved. markdown: a note from before the editor, used when there is no html.
export function startNotes({ element, html, markdown, save }: { element: HTMLElement; html: string | null; markdown: string; save: (html: string) => void }) {
  const blur = ({ editor }: { editor: Editor }) => editor.commands.blur();
  const editor: Editor = new Editor({
    element,
    extensions: [
      Extension.create({ name: "done", priority: 1000, addKeyboardShortcuts: () => ({ "Mod-Enter": blur }) }),
      Extension.create({ name: "leave", priority: 1, addKeyboardShortcuts: () => ({ Escape: blur }) }),
      StarterKit.configure({ link: { openOnClick: true, HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" } } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Write here. Try # title, - list, [] to-do or :fire" }),
      Markdown,
      Emoji.configure({
        emojis: all,
        suggestion: {
          items: findEmoji,
          render: emojiMenu,
          command({ editor, range, props }) {
            remember(props.name);
            editor.chain().focus().insertContentAt(range, { type: "emoji", attrs: { name: props.name } }).run();
          },
        },
      }),
    ],
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Notes" },
      // Plain text is read as Markdown; anything copied from a web page keeps its own formatting.
      handlePaste(view, event) {
        const text = event.clipboardData!.getData("text/plain");
        if (!text || event.clipboardData!.types.includes("text/html") || editor.isActive("codeBlock") || /^\S+$/.test(text)) return false;
        return editor.commands.insertContent(text, { contentType: "markdown" });
      },
    },
    content: html ?? markdown,
    contentType: html == null ? "markdown" : "html",
    onUpdate: () => save(editor.getHTML()),
  });
  return editor;
}
