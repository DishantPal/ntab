// The part of the timer that is always there: the running time, the end of a countdown, and loading the tab.
import { $, make } from "./dom.ts";
import { MINUTE, length } from "./timer/parse.ts";
import { createStore, left } from "./timer/store.ts";
import { toast } from "./undo.ts";

export const store = createStore();
const FILE = "./timer.js"; // built from timer/view.ts
const box = make("div", { id: "timer" }), title = document.title;
let view: Promise<{ focus: () => void }> | null = null, ticking = 0, ended = "";

export async function showTimer(panel: HTMLElement, focus: () => boolean) {
  panel.replaceChildren(box);
  try {
    const ready = await (view ??= import(FILE).then(({ mountTimer }: typeof import("./timer/view.ts")) => mountTimer({ element: box, store, toast })));
    if (focus()) ready.focus();
  } catch (error) {
    console.error(error);
    view = null;
    $("#spot .error").textContent = "The timer could not load. Your log is safe.";
  }
}

const readout = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

function tick() {
  const { run } = store.state, tab = $("#tabs [data-show=timer]");
  if (run && left(run) <= 0) {
    // Browsers only let a page you have used play a sound, so such a tab gets a head start.
    if (navigator.userActivation?.hasBeenActive === false && left(run) > -2000) return;
    const late = -left(run);
    if (!store.finish()) { clearInterval(ticking); return; }
    ended = `Done: ${run.task}`;
    if (late < 2 * MINUTE) ring();
    toast(`${length(run.min!)} done: ${run.task}`);
    return;
  }
  const time = run ? readout(run.min ? left(run) : Date.now() - run.at - 999) : "";
  tab.textContent = run ? `Timer ${time}` : "Timer";
  document.title = run ? `${time} ${run.task}` : ended || title;
}
function watch() {
  clearInterval(ticking);
  if (store.state.run) { ended = ""; ticking = setInterval(tick, 500); }
  tick();
}

function ring() {
  try {
    const audio = new AudioContext();
    [660, 880].forEach((pitch, i) => {
      const tone = audio.createOscillator(), volume = audio.createGain(), at = audio.currentTime + i * 0.25;
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.2, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.6);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.6);
    });
    setTimeout(() => audio.close(), 1500);
  } catch {} // no sound here: the title still says it is done
}

export function startTimer() {
  store.listen(watch);
  watch();
  const seen = () => { if (!document.hidden && document.hasFocus() && ended) { ended = ""; tick(); } };
  addEventListener("focus", seen);
  addEventListener("pointerdown", seen);
  addEventListener("keydown", seen);
}
