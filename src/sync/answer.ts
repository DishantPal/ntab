// The site's side of a swap: says when each part changed, takes what is newer, gives what was asked for.
import { accept, pack, times } from "./shared.ts";

export function answer(extensions: string[]) {
  addEventListener("message", ({ origin, source, data }) => {
    if (source !== parent || !extensions.includes(origin) || data?.ntab !== "give") return;
    accept(data.pack);
    parent.postMessage({ ntab: "done", pack: pack(data.want) }, origin);
  });
  // The browser delivers this only to a parent with that exact address.
  if (parent !== window) for (const extension of extensions) parent.postMessage({ ntab: "hello", times: times() }, extension);
}
