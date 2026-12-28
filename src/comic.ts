import { $, make } from "./dom.ts";
import { site } from "./platform.ts";
import { getJson, set } from "./storage.ts";

interface Comic { seed?: number; num: number | string; title: string; img: string; alt: string }
// xkcd by Randall Munroe, CC BY-NC 2.5. Backup for when /comic is not there: number and image name.
const BACKUP = "149 sandwich,221 random_number,303 compiling,327 exploits_of_a_mom,386 duty_calls,435 purity,552 correlation,605 extrapolating,688 self_description,722 computer_problems,773 university_website,903 extended_mind,927 standards,936 password_strength,974 the_general_problem,979 wisdom_of_the_ancients,1053 ten_thousand,1156 conditioning,1168 tar,1171 perl_problems,1205 is_it_worth_the_time,1343 manuals,1349 shouldnt_be_hard,1445 efficiency,1513 code_quality,1627 woosh,1739 fixing_problems,1782 team_chat".split(",");
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
let turn = 0;

// Seed = day number, so there is one comic a day. It is kept, so later tabs show it at once.
export async function showComic(panel: HTMLElement, stillShown: () => boolean, seed = today) {
  const mine = ++turn;
  let comic = getJson("comic") as Comic | null;
  if (comic?.seed !== seed) {
    try {
      const response = await fetch(site + "comic?seed=" + seed);
      comic = { seed, ...(await response.json()) } as Comic;
      if (seed === today) set("comic", JSON.stringify(comic));
    } catch {
      if (!comic || seed !== today) {
        const [num, name] = BACKUP[seed % BACKUP.length].split(" ");
        comic = { num, title: name.replaceAll("_", " "), img: `https://imgs.xkcd.com/comics/${name}.png`, alt: "" };
      }
    }
    if (mine !== turn || !stillShown()) return; // something else was picked meanwhile
  }
  const { num, title, img: src, alt } = comic!;
  const img = make("img", { alt: "xkcd comic: " + title, title: alt });
  const enlarge = () => {
    Object.assign($("#zoom img"), { src, alt: img.alt });
    $("#zoom p").textContent = alt;
    $<HTMLDialogElement>("#zoom").showModal();
  };
  const card = make("div", { id: "card" },
    make("button", { id: "comic", title: "Click to enlarge", ariaLabel: "Enlarge comic: " + title, onclick: enlarge }, img),
    make("footer", {},
      make("a", { href: `https://xkcd.com/${num}/` }, `xkcd: ${title}`),
      make("button", { onclick: () => showComic(panel, stillShown, Math.floor(Math.random() * 1e6)) }, "Another")));
  img.onload = () => card.classList.add("ready");
  img.onerror = () => { card.firstChild!.replaceWith(make("p", { className: "missing" }, "The comic could not load. You may be offline.")); card.classList.add("ready"); };
  img.src = src;
  panel.replaceChildren(card);
}
