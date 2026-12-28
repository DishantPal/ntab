import { parseUrl } from "./address.ts";
import { getJson, isPair, type Pair } from "./storage.ts";

// %s is where the words go.
export const ENGINES: Pair[] = [
  ["Google", "https://www.google.com/search?q=%s"],
  ["DuckDuckGo", "https://duckduckgo.com/?q=%s"],
  ["Claude", "https://claude.ai/new?q=%s"],
  ["ChatGPT", "https://chatgpt.com/?q=%s"],
  ["Grok", "https://grok.com/?q=%s"],
];
// Reached with @ only, to keep the dropdown short.
export const SITES: Pair[] = [
  ["YouTube", "https://www.youtube.com/results?search_query=%s"],
  ["GitHub", "https://github.com/search?q=%s"],
  ["Gmail", "https://mail.google.com/mail/u/0/#search/%s"],
  ["Drive", "https://drive.google.com/drive/search?q=%s"],
  ["Maps", "https://www.google.com/maps/search/?api=1&query=%s"],
  ["Wikipedia", "https://en.wikipedia.org/w/index.php?search=%s"],
  ["Reddit", "https://www.reddit.com/search/?q=%s"],
  ["Amazon", "https://www.amazon.com/s?k=%s"],
];

export const engineUrl = (template: string) => (template.includes("%s") && parseUrl(template)?.includes("%s") ? parseUrl(template) : null);
export const searchUrl = (template: string, words: string) => template.replace("%s", () => encodeURIComponent(words));

export function ownEngines(): Pair[] {
  const saved = getJson("engines");
  return Array.isArray(saved) ? saved.filter((item): item is Pair => isPair(item) && !!engineUrl(item[1])) : [];
}
