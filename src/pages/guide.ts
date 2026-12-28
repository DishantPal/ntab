// The Guide's keyboard, and steps for one browser at a time. Without this script every step is simply shown.
import { $, $$, make } from "../dom.ts";

// Keep these the same as src/shortcuts.ts.
const DOES: Record<string, string> = {
  s: "Search. With Shift, choose the search engine.", a: "Add a site.", c: "Show the comic.", n: "Write in your notes.",
  t: "Type a line in the timer.", e: "Open Settings.", "/": "Search. With Shift it's ?, the list of shortcuts.",
};
for (let i = 1; i <= 9; i++) DOES[i] = `Open your ${["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"][i - 1]} site.`;

const board = $("#board"), does = $("#does");
function press(key: string) {
  for (const other of $$("#board button")) other.setAttribute("aria-pressed", String(other.dataset.key === key));
  does.replaceChildren(make("kbd", {}, key.toUpperCase()), " ", DOES[key]);
}
board.append(...["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm/"].map((row) => make("div", {}, ...[...row].map((key) => {
  const label = key.toUpperCase();
  if (!DOES[key]) return make("span", { ariaHidden: "true" }, label);
  const button = make("button", { ariaLabel: `${label}: ${DOES[key]}`, onclick: () => press(key) }, label);
  button.dataset.key = key;
  button.setAttribute("aria-pressed", "false");
  return button;
}))));
$(".board").hidden = false;
addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key === "?" ? "/" : event.key.toLowerCase();
  if (!Object.hasOwn(DOES, key)) return;
  event.preventDefault();
  press(key);
});

const parts = $$("[data-browser]"), choice = $(".switch"), agent = navigator.userAgent;
function show(name: string) {
  for (const part of parts) part.hidden = part.dataset.browser !== name;
  for (const button of $$(".switch button")) button.setAttribute("aria-pressed", String(button.textContent === name));
}
choice.append(...parts.map((part) => make("button", { onclick: () => show(part.dataset.browser!) }, part.dataset.browser!)));
choice.hidden = false;
show(/Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "Chrome");
