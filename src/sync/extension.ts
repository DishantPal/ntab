// The extension's side: opens the site's sync page, swaps what is newer, and closes it again.
import { make } from "../dom.ts";
import { site } from "../platform.ts";
import { get, watchers, write, type Kept } from "../storage.ts";
import { accept, newerThan, pack, times, type Times } from "./shared.ts";

/** Returns what changed here, or null when the site could not be reached. */
export function syncOnce(wait = 5000) {
  return new Promise<Kept[] | null>((resolve) => {
    const frame = make("iframe", { src: site + "sync", hidden: true, title: "Sync" });
    // The very first time, whatever the site has wins: this side only has defaults.
    const first = get("synced") === null;
    const end = (result: Kept[] | null) => { removeEventListener("message", listen); clearTimeout(timer); frame.remove(); resolve(result); };
    const timer = setTimeout(() => end(null), wait);
    function listen({ origin, source, data }: MessageEvent) {
      if (source !== frame.contentWindow || origin !== new URL(site).origin) return;
      if (data?.ntab === "hello") {
        const theirs = data.times as Times, mine = times();
        const want = first ? Object.keys(theirs) as Kept[] : newerThan(theirs, mine);
        const give = first ? newerThan(mine, theirs).filter((key) => !theirs[key]) : newerThan(mine, theirs);
        frame.contentWindow!.postMessage({ ntab: "give", want, pack: pack(give) }, origin);
      } else if (data?.ntab === "done") {
        const changed = accept(data.pack, first);
        write("synced", "1");
        end(changed);
      }
    }
    addEventListener("message", listen);
    document.body.append(frame);
  });
}

let busy = false, again = false;
export async function sync(show: (changed: Kept[]) => void) {
  if (busy) { again = true; return; }
  busy = true;
  try {
    // A site that was just updated may answer only the second time.
    const changed = (await syncOnce()) ?? (await syncOnce());
    if (changed?.length) show(changed);
  } finally {
    busy = false;
  }
  if (again) { again = false; await sync(show); }
}

/** Now, a moment after every change here, and whenever this tab is looked at again. */
export async function keepInSync(show: (changed: Kept[]) => void) {
  let soon = 0;
  watchers.push(() => { clearTimeout(soon); soon = setTimeout(() => sync(show), 1500); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(show); });
  await sync(show);
}
