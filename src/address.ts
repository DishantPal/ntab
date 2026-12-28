// Only http(s), so nothing typed or saved can run a javascript: address.
export function parseUrl(text: string) {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : "https://" + text);
    // Chrome turns "a b" into the host "a%20b" instead of rejecting it.
    return /^https?:$/.test(url.protocol) && !url.hostname.includes("%") ? url.href : null;
  } catch {
    return null;
  }
}

// "github.com/x" is an address; "next.js" and "hello world" are searches.
export function typedAddress(text: string) {
  const address = /^(https?:\/\/\S+|localhost(:\d+)?(\/\S*)?|([\w-]+\.)+(?!(js|ts|jsx|tsx|json|css|html|txt)\b)[a-z]{2,}(:\d+)?([/?#]\S*)?)$/i.test(text);
  return address ? parseUrl((/^localhost/i.test(text) ? "http://" : "") + text) : null;
}

export const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
