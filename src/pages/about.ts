// The timer line on the About page. It uses ntab's own reader, so it answers exactly as ntab would.
import { $, $$, make } from "../dom.ts";
import { describe, parse } from "../timer/parse.ts";

const input = $<HTMLInputElement>("#line"), view = $(".typed div"), says = $("#says"), examples = $$<HTMLButtonElement>(".chips button");
let playing = 0;

function show() {
  const text = input.value, read = parse(text), [from, to] = read.mark ?? [text.length, text.length];
  view.replaceChildren(text.slice(0, from), make("b", {}, text.slice(from, to)), text.slice(to));
  view.scrollLeft = input.scrollLeft;
  says.textContent = text.trim() ? describe(read) : "Try: write report 25m";
}
const stop = () => { clearTimeout(playing); playing = -1; };

input.oninput = input.onscroll = show;
input.onfocus = stop;
for (const button of examples) button.onclick = () => { stop(); input.value = button.textContent!; input.focus(); show(); };

// Types the examples by itself while the line is in sight, until someone takes over.
function play(example: number, letters: number) {
  if (playing === -1) return;
  const text = examples[example].textContent!;
  input.value = text.slice(0, letters);
  show();
  playing = letters < text.length ? setTimeout(play, 70, example, letters + 1) : setTimeout(play, 2600, (example + 1) % examples.length, 1);
}
show();
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  new IntersectionObserver(([{ isIntersecting }]) => {
    if (playing === -1) return;
    clearTimeout(playing);
    if (isIntersecting) play(0, 1);
  }, { threshold: 0.6 }).observe($(".typed"));
}
