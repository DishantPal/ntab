// The grey text: what could come next in the line.
import { AFTER_LENGTH, clock, length, lengthFirst, MINUTE } from "./parse.ts";
import type { State } from "./store.ts";

const COMMON = "report review client call meeting email write design plan prepare presentation invoice deploy release testing debug document documentation research interview candidate customer support standup planning project proposal budget contract payment feedback follow schedule discuss discussion update upgrade website landing page pricing checkout dashboard database backend frontend migration refactor feature bugfix issue ticket sprint roadmap strategy marketing campaign content article blog newsletter social video record editing draft proofread translate read reading study learn course practice exercise workout walk lunch break cleaning shopping groceries laundry cooking travel booking expenses accounting taxes reconcile payroll hiring onboarding training workshop webinar conference analysis analytics metrics spreadsheet slides deck prototype wireframe mockup illustration logo branding photo security audit monitoring incident hotfix optimize performance automation script integration webhook install configure setup backup organize inbox messages respond approve approval estimate quote order inventory shipping supplier vendor partner investor pitch fundraising legal compliance policy brainstorm brief summary notes journal personal family doctor appointment errands homework assignment thesis essay chapter lecture revision exam code coding commit pull request merge infrastructure server domain account login signup profile settings notification search template component library package publish launch outreach leads sales demo negotiation renewal retro retrospective weekly monthly quarterly daily priorities goals tasks cleanup admin paperwork".split(" ");

export interface Next {
  typed: string; // the part already typed
  options: string[]; // whole parts that fit it, best first
  space: string; // added after taking one
  idle?: boolean; // nothing typed: only shown on request
}
export interface Known { state: Pick<State, "log" | "plan">; words?: string[][] | null; now?: number; ref?: number; plan?: boolean }

const latestTasks = (log: State["log"]) => [...new Map([...log].sort((a, b) => a.at - b.at).map(({ task }) => [task.toLowerCase(), task])).values()].reverse();

function completeWord(typed: string, tasks: string[], big?: string[][] | null) {
  const start = typed.toLowerCase(), fits = (word: string) => word.startsWith(start) && word.length > start.length;
  if (start.length < 2) return [];
  const used = tasks.flatMap((task) => task.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []);
  const near = [...new Set([...used.filter(fits), ...(COMMON.includes(start) ? [] : COMMON.filter(fits))])];
  // The big list only helps with a word nothing else knows, and never extends one that is already whole.
  if (near.length || start.length < 3 || !big || big.some((words) => words.includes(start))) return near;
  return big.flatMap((words) => words.filter(fits).sort((a, b) => a.length - b.length)).slice(0, 5);
}

export function next(raw: string, { state: { log, plan }, words, now = Date.now(), ref, plan: planning }: Known): Next {
  const tasks = latestTasks(log), low = raw.toLowerCase();
  const none: Next = { typed: "", options: [], space: "" };
  const result = (typed: string, options: string[], space = ""): Next => ({ typed, space, options: options.filter((option) => option.length > typed.length && option.toLowerCase().startsWith(typed.toLowerCase())) });
  if (!raw.trim()) return raw ? none : { typed: "", options: tasks, space: " ", idle: true };

  const whole = raw.length < 2 ? [] : tasks.filter((task) => task.length > raw.length && task.toLowerCase().startsWith(low));
  if (whole.length) return result(raw, whole, " ");

  const lengths = (task: string) => {
    const usual = log.filter((entry) => entry.min && entry.task.toLowerCase() === task.trim().toLowerCase()).sort((a, b) => b.at - a.at)[0]?.min;
    return [...new Set([usual ?? 30, 15, 30, 45, 60, 90, 120])].map(length);
  };
  const after = raw.match(AFTER_LENGTH);
  if (after && /^(?:|a|at|at\s.*|f|fr|fro|from.*|l|la|lat|late)$/i.test(after[3] ?? "")) {
    // When the last plan ends, else the next half hour.
    const half = 30 * MINUTE, planned = Math.max(0, ...plan.map((entry) => (entry.at ? entry.at + (entry.min || 30) * MINUTE : 0)));
    const free = planned > now ? planned : Math.ceil(now / half) * half;
    const lastLog = Math.max(0, ...log.map((entry) => entry.at + entry.min * MINUTE));
    const times = ref && !planning ? [ref] : [...(ref ? [ref] : []), free, ...(!ref && lastLog < now && lastLog > now - 12 * 60 * MINUTE ? [lastLog] : [])];
    return result(after[3] ?? "", [...new Set(times.map((time) => "at " + clock(time))), ...(ref && !planning ? [] : ["later"])]);
  }
  const number = raw.match(/^(.*\S)\s+(\d\S*)?$/);
  if (number && !lengthFirst(raw)) return result(number[2] ?? "", lengths(number[1]));

  const known = tasks.some((task) => task.toLowerCase() === low);
  const last = raw.match(/(?:^|\s)([a-z][a-z'-]*)$/i);
  if (last && !known) return result(last[1], completeWord(last[1], tasks, words), " ");
  return known ? result("", lengths(raw).map((option) => " " + option)) : none;
}
