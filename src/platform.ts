// The site and the extension are the same page. build.mjs fills these in; without it (tests) this is the site.
declare const EXTENSION: boolean, SITE: string;
export const inExtension = typeof EXTENSION !== "undefined" && EXTENSION;
/** Where the site is, seen from here. */
export const site = typeof SITE !== "undefined" && inExtension ? SITE + "/" : "";
