# ntab

A fast new tab page: tiles, search, a comic, notes and a timer. Live at https://ntab.fyi

```sh
npm install
npm run dev           # local site, with /comic
npm run check         # types
npm test              # logic
npm run test:browser  # the whole page, in your installed Chrome
npm run build:extension   # the Chrome extension, in dist-extension
npm run test:extension    # the extension, needs: npx playwright install chromium
```

Every push to `main` goes live through Cloudflare. Other branches get a preview link.

- `src/app.ts` starts the page; each part has its own file next to it
- `src/timer/`: `parse` reads the line, `suggest` offers the grey text, `store` keeps the data, `view` draws the tab
- `src/notes/`: the notes editor, loaded only when needed
- `src/worker.ts` answers `/comic`; `src/sw.js` makes the page work offline
- `src/sync/`: how the extension and the site swap data. `shared.ts` has the rules
- `src/pages/`: About, Guide and Privacy, built from ntab's own parts
- `src/extension/`: the manifest. `src/icons/`: all icons, drawn from `icon.svg`
- `build.mjs` turns `src` into `dist`, the only public folder, and `dist-extension`

To try the extension: `chrome://extensions`, Developer mode, Load unpacked, pick `dist-extension`.
The `key` in the manifest gives it the same id as in the Chrome Web Store. Only ids in `EXTENSIONS` in `src/sync/shared.ts` can sync.

Word suggestions use [SCOWL](src/timer/words-license.txt).

## Licence

The code is [MIT](LICENSE). The word list and the photos in `src/pages/shots` keep their own licences. Comics are by [xkcd](https://xkcd.com/license.html), for non-commercial use only.
