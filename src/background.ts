import { $, make } from "./dom.ts";
import { PHOTOS, photoUrl } from "./photos.ts";
import { get, set } from "./storage.ts";

const error = $("#looks .error"), file = $<HTMLInputElement>("#file"), grid = $(".grid");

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
