# ntab

A fast new tab page: tiles, search, a comic, notes and a timer. Live at https://ntab.fyi

```sh
npm install
npm run dev           # local site, with /comic
npm run check         # types
npm test              # logic
npm run test:browser  # the whole page, in your installed Chrome
```

Every push to `main` goes live through Cloudflare. Other branches get a preview link.

- `src/app.ts` starts the page; each part has its own file next to it
- `src/timer/`: `parse` reads the line, `suggest` offers the grey text, `store` keeps the data, `view` draws the tab
- `src/notes/`: the notes editor, loaded only when needed
- `src/worker.ts` answers `/comic`; `src/sw.js` makes the page work offline
- `build.mjs` turns `src` into `dist`, the only public folder

Word suggestions use [SCOWL](src/timer/words-license.txt).
