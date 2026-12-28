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

const CLOCKS = ["off", "12", "24", "12d", "24d", "d"]; // hours, and d for the date
/** The saved choice. "on" is from the first version, a checkbox. */
export const clockChoice = () => { const saved = get("clock") ?? ""; return saved === "on" ? "12" : CLOCKS.includes(saved) ? saved : "off"; };

export function clockParts(choice: string, now = new Date()) {
  const part = (options: Intl.DateTimeFormatOptions) => now.toLocaleDateString([], options);
  return {
    time: choice.startsWith("12") ? now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase()
      : choice.startsWith("24") ? now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "",
    date: choice.endsWith("d") ? `${part({ weekday: "short" })}, ${part({ day: "numeric" })} ${part({ month: "short" })}` : "",
  };
}
/** Every choice, written as it would look now. */
export const clockLabels = () => CLOCKS.map((choice) => ({ choice, label: Object.values(clockParts(choice)).filter(Boolean).join(" · ") || "Off" }));

let ticking = 0;
export function showClock() {
  clearTimeout(ticking);
  const now = new Date(), { time, date } = clockParts(clockChoice(), now);
  $("#clock").hidden = !time && !date;
  $("#clock b").textContent = time;
  $("#clock span").textContent = date;
  if (!time && !date) return;
  ticking = setTimeout(showClock, 60_000 - (now.getTime() % 60_000));
}

export function startGreeting() {
  set("greeting", String(pick));
  showGreeting();
  showClock();
}
