import { $, make } from "./dom.ts";
import { get, set } from "./storage.ts";

// Free Unsplash photos: key, name, photographer, image id.
const PHOTOS = [
  ["space", "Space", "Jeremy Thomas", "1465101046530-73398c7f28ca"],
  ["aurora", "Aurora", "Lightscape", "1531366936337-7c912a4589a7"],
  ["mountains", "Peaks", "Alessio Soggetti", "1551309292-e185c0b6e22a"],
  ["forest", "Mist", "Inggrid Koe", "1486707471592-8e7eb7e36f78"],
  ["ocean", "Ocean", "Mike Iukhtenko", "1468657988500-aca2be09f4c6"],
  ["desert", "Dunes", "Jeremy Bishop", "1502526830269-3bf50994d57c"],
  ["city", "City", "Benni Talent", "1492086517200-9393d4eb53bf"],
];
const error = $("#looks .error"), file = $<HTMLInputElement>("#file"), grid = $(".grid");
const photoUrl = (id: string, width: number) => `https://images.unsplash.com/photo-${id}?w=${width}&q=70&auto=format&fit=crop`;

export function showTheme() {
  const theme = get("theme") ?? "space";
  const preset = PHOTOS.find(([key]) => key === theme);
  const image = theme === "photo" ? get("photo") : preset && photoUrl(preset[3], 1920);
  document.documentElement.classList.toggle("photo", !!image);
  // The dark colour shows while the photo loads, so white text is readable from the start.
  document.body.style.background = image ? `linear-gradient(#0004, #0006), url("${image}") center / cover no-repeat fixed #16171a` : "";
  for (const button of grid.children as Iterable<HTMLElement>) button.setAttribute("aria-pressed", String(button.dataset.theme === (image ? theme : "plain")));
}

function setTheme(theme: string, photo?: string) {
  const saved = (!photo || set("photo", photo)) && set("theme", theme);
  error.textContent = saved ? "" : "Could not save. The photo may be too big, or storage is blocked.";
  showTheme();
}

// localStorage holds about 5 MB, so photos are scaled to at most 1920px and saved as JPEG.
async function shrink(source: File) {
  const img = make("img", { src: URL.createObjectURL(source) });
  try {
    await img.decode();
    const scale = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = make("canvas", { width: Math.max(1, Math.round(img.naturalWidth * scale)), height: Math.max(1, Math.round(img.naturalHeight * scale)) });
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

function choice(theme: string, name: string, title: string, image: string | null, onclick: () => void) {
  const button = make("button", { title, onclick }, make("span", {}, name));
  button.dataset.theme = theme;
  if (image) button.style.backgroundImage = `url("${image}")`;
  return button;
}

/** Fills the background part of Settings. */
export function showChoices() {
  grid.replaceChildren(
    ...PHOTOS.map(([key, name, author, id]) => choice(key, name, `Photo by ${author} on Unsplash`, photoUrl(id, 240), () => setTheme(key))),
    choice("plain", "None", "No background", null, () => setTheme("plain")),
    // First click brings a saved photo back; clicking it again picks a new one.
    choice("photo", "Upload yours", "Use your own photo", get("photo"), () => { if (get("photo") && get("theme") !== "photo") setTheme("photo"); else file.click(); }));
  error.textContent = "";
  showTheme();
}

file.onchange = async () => {
  const picked = file.files?.[0];
  file.value = "";
  if (!picked) return;
  try {
    setTheme("photo", await shrink(picked));
    (grid.lastChild as HTMLElement).style.backgroundImage = `url("${get("photo")}")`;
  } catch {
    error.textContent = "This browser could not read that image. Try a JPG or PNG.";
  }
};
