import { $ } from "./dom.ts";

let timer = 0;
/** A short message at the top, clear of the tabs. With undo, it stays 10 seconds and offers to take the change back. */
export function toast(text: string, undo?: () => void) {
  const box = $("#toast"), button = $<HTMLButtonElement>("#toast button");
  $("#toast span").textContent = text;
  button.hidden = !undo;
  button.onclick = () => { box.hidden = true; undo?.(); };
  box.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { box.hidden = true; }, undo ? 10_000 : 4_000);
}
