// Serves dist like Cloudflare does, with a made-up /comic.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const TYPES = { html: "text/html", js: "text/javascript", txt: "text/plain", svg: "image/svg+xml", png: "image/png", ico: "image/x-icon", webp: "image/webp", woff2: "font/woff2" };
createServer(async (request, response) => {
  const url = new URL(request.url, "http://x"), name = url.pathname === "/" ? "index.html" : /^\/\w+$/.test(url.pathname) && url.pathname !== "/comic" ? url.pathname.slice(1) + ".html" : url.pathname.slice(1);
  if (name === "comic") {
    const seed = Number(url.searchParams.get("seed"));
    response.setHeader("Content-Type", "application/json");
    return response.end(JSON.stringify({ num: seed, title: "C" + seed, img: `https://imgs.xkcd.com/comics/${seed}.png`, alt: "hover joke" }));
  }
  try {
    const body = await readFile(new URL("../../dist/" + name, import.meta.url));
    response.setHeader("Content-Type", TYPES[name.split(".").pop()] ?? "application/octet-stream");
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(8130, "127.0.0.1");
