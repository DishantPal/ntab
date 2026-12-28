// Runs in ntab.fyi/sync, a page with nothing to see that the extension opens inside itself for a moment.
import { accept, EXTENSIONS, pack, times } from "./shared.ts";

addEventListener("message", ({ origin, source, data }) => {
  if (source !== parent || !EXTENSIONS.includes(origin) || data?.ntab !== "give") return;
  accept(data.pack);
  parent.postMessage({ ntab: "done", pack: pack(data.want) }, origin);
});
// The browser delivers this only to a parent with that exact address.
if (parent !== window) for (const extension of EXTENSIONS) parent.postMessage({ ntab: "hello", times: times() }, extension);
