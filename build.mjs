// src -> dist (the site), with "extension" src -> dist-extension (Chrome), with "firefox" src -> dist-firefox.
import { build } from "esbuild";
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";

const firefox = process.argv.includes("firefox"), extension = firefox || process.argv.includes("extension"), SITE = process.env.SITE ?? "https://ntab.fyi"; // tests use a local one
const out = !extension ? "dist" : (firefox ? "dist-firefox" : "dist-extension") + (process.env.SITE ? "-test" : "");
await rm(out, { recursive: true, force: true });
await mkdir(out);

const options = { bundle: true, minify: true, target: "es2022", format: "esm", logLevel: "warning", define: { EXTENSION: String(extension), SITE: JSON.stringify(SITE) } };
const text = async (entry) => (await build({ ...options, format: "iife", entryPoints: [entry], write: false, outdir: out })).outputFiles[0].text.trim();
const swap = (page, tag, code) => {
  if (!page.includes(tag)) throw new Error(`No ${tag} in the page`);
  return page.replace(tag, () => code);
};
const [css, js, html] = await Promise.all([text("src/style.css"), text("src/app.ts"), readFile("src/index.html", "utf8")]);
const styled = swap(html, '<link rel="stylesheet" href="style.css">', `<style>${css}</style>`), app = '<script src="app.ts"></script>';
const entries = { notes: "src/notes/editor.ts", timer: "src/timer/view.ts" };

if (extension) {
  // Extensions may not run code that is written inside the page.
  const manifest = JSON.parse(await readFile("src/extension/manifest.json", "utf8"));
  manifest.host_permissions = [`${SITE}/*`];
  if (firefox) {
    delete manifest.key;
    Object.assign(manifest, JSON.parse(await readFile("src/extension/firefox.json", "utf8")));
    manifest.content_scripts = [{ matches: [`${SITE}/sync`], js: ["sync.js"], all_frames: true }];
    entries.sync = "src/sync/firefox.ts";
  }
  await writeFile(`${out}/index.html`, swap(styled, app, '<script src="app.js"></script>'));
  await writeFile(`${out}/app.js`, js);
  await writeFile(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
} else {
  // The site carries its code in the page, so it paints without waiting for anything else.
  await writeFile(`${out}/index.html`, swap(styled, app, `<script>${js}</script>`));
  await writeFile(`${out}/sync.html`, swap(await readFile("src/sync/sync.html", "utf8"), '<script src="site.ts"></script>', `<script>${await text("src/sync/site.ts")}</script>`));
  entries.sw = "src/sw.js";
  await buildPages();
}
const icons = ["favicon.ico", "icon.svg", ...(extension ? ["icon-16.png", "icon-48.png", "icon-128.png"] : ["apple-touch-icon.png"])];
for (const name of icons) await copyFile(`src/icons/${name}`, `${out}/${name}`);
await build({ ...options, entryPoints: entries, outdir: out });
for (const name of ["words.txt", "words-license.txt"]) await copyFile(`src/timer/${name}`, `${out}/${name}`);

// About, Guide and Privacy: one layout, and a first line with "title | description".
async function buildPages() {
  const from = "src/pages/", layout = await readFile(from + "layout.html", "utf8");
  const css = await text(from + "pages.css");
  for (const name of ["about", "guide", "privacy"]) {
    const [, title, description, body] = (await readFile(`${from}${name}.html`, "utf8")).match(/^<!-- (.+?) \| (.+?) -->\n([^]*)$/);
    const parts = { name, title, description, css, body, script: await text(`${from}${name}.ts`) };
    const page = layout.replace(/\{\{(\w+)\}\}/g, (_, part) => parts[part]);
    await writeFile(`${out}/${name}.html`, swap(page, `<a href="${name}">`, `<a href="${name}" aria-current="page">`));
  }
  for (const name of await readdir(from + "shots")) await copyFile(`${from}shots/${name}`, `${out}/${name}`);
  for (const name of ["robots.txt", "sitemap.xml", "_headers"]) await copyFile(from + name, `${out}/${name}`);
}
