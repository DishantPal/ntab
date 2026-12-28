# ntab plan

A personal new tab / home page: fast, small, works offline, keeps everything in the browser. No accounts, no tracking.

## Sprint 1: the website (live)

1. **Structure**: TypeScript in small files, no framework, esbuild joins them into one page. Unit and browser tests.
2. **Timer tab** (`T`): one line with grey suggestions.
   - `write report 25m` + Enter starts, Shift+Enter logs
   - `call 1h at 2pm` logs, `call 1h at 6pm` plans, `call later` plans with no time
   - Click an entry to edit it, clear a day or the plan
   - The log is kept in full; the last 7 days are shown
   - The running time shows in the tab title. At the end: a short sound, the title and a message. No permission asked.
3. **Undo** for 10 seconds instead of "are you sure?"
4. **Search bar**: your tiles, addresses opened before, `@youtube` and others, `@note`, `@timer`, your own engines
5. **Backup and restore** as one file
6. **Clock**: off, 12 or 24 hours, with or without the date, or only the date. The Timer follows the 24-hour choice

## Sprint 2: the extension

1. **Chrome extension** from the same source: ntab on every new tab, with the browser's own search engine first
2. **Sync** with ntab.fyi in the same browser, both ways. Newer copy wins, timer entries are joined. The search engine choice stays separate
3. `Ctrl+Enter` searches in a new tab

4. **Pages**: `/about`, `/guide`, `/privacy`, and a preview for shared links

Next: Firefox (check that sync works there), store text and screenshots, launch on r/startpages.

## Left out on purpose

Calculator, units, notes search, browser history, open tabs, bookmarks, live search suggestions, weather, repeating tasks, calendar sync, accounts.

## Framework

None for now. Look again if the same data has to be updated by hand in three or more places. First choice then: Preact.
