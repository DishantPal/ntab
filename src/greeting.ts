import { $ } from "./dom.ts";
import { get, set } from "./storage.ts";

// Each list has the same length; % is where the name goes.
const greetings = {
  morning: ["Good morning%", "Morning%. What's first?", "Rise and shine%", "Fresh start%", "Hello%. Coffee yet?", "New day%. Let's go"],
  afternoon: ["Good afternoon%", "Hello again%", "How's the day going%?", "Keep going%", "Hey%. What's next?", "Halfway there%"],
  evening: ["Good evening%", "Evening%. Winding down?", "Nice work today%", "Hey%. One last thing?", "Welcome back%", "Almost done%?"],
  night: ["Still up%?", "Night owl mode%", "Late one%?", "Quiet hours%", "Burning the midnight oil%?", "Sleep soon%?"],
};
export const partOfDay = (hour: number) => (hour < 5 || hour >= 22 ? "night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");

// A new one on every load, never the same twice in a row.
const pick = ((Number(get("greeting")) || 0) + 1 + Math.floor(Math.random() * 5)) % 6;

export function showGreeting() {
  const name = get("name");
  $("#greeting").textContent = greetings[partOfDay(new Date().getHours())][pick].replace("%", () => (name ? ", " + name : ""));
}

let ticking = 0;
export function showClock() {
  clearTimeout(ticking);
  const on = get("clock") === "on", now = new Date();
  $("#clock").hidden = !on;
  if (!on) return;
  $("#clock").textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  ticking = setTimeout(showClock, 60_000 - (now.getTime() % 60_000));
}

export function startGreeting() {
  set("greeting", String(pick));
  showGreeting();
  showClock();
}
