// GET /comic?seed=123 -> one xkcd comic. The same seed gives the same comic, so answers can be cached.
// Needed because xkcd.com does not let other sites' pages read its JSON.
const read = async (url: string, ttl: number) => {
  const response = await fetch(url, { cf: { cacheTtl: ttl, cacheEverything: true } } as RequestInit);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
};

// Cloudflare serves the files in dist by itself; only addresses without a file reach this.
export default {
  fetch(request: Request) {
    const url = new URL(request.url);
    return request.method === "GET" && url.pathname === "/comic" ? comic(url) : new Response("Not found", { status: 404 });
  },
};

async function comic(url: URL) {
  const seed = Number(url.searchParams.get("seed"));
  if (!Number.isSafeInteger(seed) || seed < 0) return new Response("seed must be a whole number", { status: 400 });
  try {
    const latest = (await read("https://xkcd.com/info.0.json", 86400)).num; // new comics come Mon, Wed and Fri
    let number = 1 + ((Math.imul(seed, 2654435761) >>> 0) % latest); // spreads neighbouring days across the archive
    if (number === 404) number = 405; // xkcd 404 is, on purpose, a 404 page
    const { num, safe_title: title, img, alt } = await read(`https://xkcd.com/${number}/info.0.json`, 2592000);
    return Response.json({ num, title, img, alt }, { headers: { "Cache-Control": "public, max-age=604800" } });
  } catch (error) {
    console.error(error);
    return new Response("xkcd is not reachable", { status: 502 });
  }
}
