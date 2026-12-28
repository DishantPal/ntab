// Firefox gives every installed copy its own secret address, so the site cannot know whom to trust.
// There the extension puts this script into ntab.fyi/sync, and it answers only the extension it came with.
import { answer } from "./answer.ts";

declare const chrome: { runtime: { getURL(path: string): string } };
answer([new URL(chrome.runtime.getURL("")).origin]);
