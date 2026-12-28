// src -> dist. The page carries its own styles and code, so it paints without waiting for anything else.
import { build } from "esbuild";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await mkdir("dist");
const options = { bundle: true, minify: true, target: "es2022", format: "esm", logLevel: "warning" };
const inline = async (entry, format) => (await build({ ...options, format, entryPoints: [entry], write: false, outdir: "dist" })).outputFiles[0].text.trim();

const [css, js, html] = await Promise.all([inline("src/style.css"), inline("src/app.ts", "iife"), readFile("src/index.html", "utf8")]);
const swap = (page, tag, text) => {
  if (!page.includes(tag)) throw new Error(`src/index.html has no ${tag}`);
  return page.replace(tag, () => text);
};
await Promise.all([
  writeFile("dist/index.html", swap(swap(html, '<link rel="stylesheet" href="style.css">', `<style>${css}</style>`), '<script src="app.ts"></script>', `<script>${js}</script>`)),
  build({ ...options, entryPoints: { notes: "src/notes/editor.ts", timer: "src/timer/view.ts", sw: "src/sw.js" }, outdir: "dist" }),
  ...["words.txt", "words-license.txt"].map((name) => copyFile("src/timer/" + name, "dist/" + name)),
]);
