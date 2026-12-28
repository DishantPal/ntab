// Opens the page, the notes editor and the timer from this computer every time, then refreshes the copies in the background.
const PAGE = "page", IMAGES = "images", KEEP = 6;
const FILES = ["notes.js", "timer.js", "words.txt", "sync"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(PAGE).then((cache) => cache.addAll(["./", ...FILES])));
});
self.addEventListener("activate", (event) => event.waitUntil(clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (FILES.some((name) => request.url === registration.scope + name)) event.respondWith(page(event, request.url));
  // Only ntab itself: About, Guide and Privacy come from the network.
  else if (request.mode === "navigate" && request.url.split(/[?#]/)[0] === registration.scope) event.respondWith(page(event, "./"));
  // Only the big background and the comic. Site icons are left to the browser's own cache.
  else if (/^https:\/\/(imgs\.xkcd\.com\/|images\.unsplash\.com\/.*w=1920)/.test(request.url)) event.respondWith(image(event));
});

async function page(event, path) {
  const cache = await caches.open(PAGE);
  const saved = await cache.match(path);
  const fresh = fetch(path, { cache: "no-cache" }).then(async (response) => {
    if (response.ok) await cache.put(path, response.clone());
    return response;
  });
  if (!saved) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return saved;
}

async function image({ request }) {
  const cache = await caches.open(IMAGES);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok || response.type === "opaque") {
    await cache.put(request.url, response.clone()).catch(() => {}); // a full disk must not hide the image
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, -KEEP).map((key) => cache.delete(key)));
  }
  return response;
}
