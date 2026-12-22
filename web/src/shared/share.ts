// Shareable app state in the URL hash (#s=<base64url JSON>&f=<field>&t=<tab>), shared by the apps: any view can be
// shared, and a PDF figure can link back to the exact field it came from.
export function encodeState(v: unknown) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(v)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeState<T>(s: string): T | null {
  try {
    return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))))) as T;
  } catch {
    return null;
  }
}

/** The hash fields: encoded state, linked field, tab. */
export function readHash() {
  const h = new URLSearchParams(typeof location === "undefined" ? "" : location.hash.replace(/^#/, ""));
  return { s: h.get("s"), field: h.get("f"), tab: h.get("t"), built: h.get("b") };
}

/** What to tell someone whose link won't show what its sender saw; null if there is nothing to say. */
export function linkNotice(built: string): string | null {
  const h = opened;
  if (!h.s) return null;
  if (!decodeState(h.s)) return "This link is damaged or was cut short, so the app opened with its usual settings.";
  if (h.built === built) return null;
  return `${h.built ? `This link was made with the ${h.built} data.` : "This link doesn't say which data it was made with."} The app now uses the ${built} data, so the numbers may differ from the ones you saw.`;
}

/** A link pasted over an open page only changes the hash, which the browser doesn't load again. Load it. (The apps' own
 *  history.replaceState doesn't fire this event.) */
if (typeof window !== "undefined") window.addEventListener("hashchange", () => location.reload());

const opened = readHash();   // the address as it was before the app started writing its own

export function shareHref(encoded: string, field?: string, tab?: string, built?: string) {
  const base = location.href.split("#")[0];
  const q = new URLSearchParams({ s: encoded });
  if (field) q.set("f", field);
  if (tab) q.set("t", tab);
  if (built) q.set("b", built);
  return `${base}#${q.toString()}`;
}
