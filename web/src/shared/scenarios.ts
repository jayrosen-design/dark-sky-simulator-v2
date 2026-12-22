// Scenarios a person saves under a name, shared by the apps. They stay in this browser: there is no account and no server (ADR 0028). Each is
// the same encoded state a link carries, so what is saved is the settings, and the figures are worked out again with the current data.
export interface Saved { name: string; s: string }

const key = (app: string) => `${app}.scenarios`;
const held = new Map<string, Saved[]>();   // lists the browser refused to store, kept until the page closes
const isSaved = (v: unknown): v is Saved => typeof (v as Saved)?.name === "string" && typeof (v as Saved)?.s === "string";

export function readSaved(app: string): Saved[] {
  const h = held.get(app);
  if (h) return h;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key(app)) ?? "[]");
    return Array.isArray(v) ? v.filter(isSaved) : [];
  } catch { return []; }
}

/** False if the browser refused to store the list (blocked or full). It is then kept only until the page closes. */
export function writeSaved(app: string, list: Saved[]): boolean {
  try { localStorage.setItem(key(app), JSON.stringify(list)); held.delete(app); return true; } catch { held.set(app, list); return false; }
}

/** The list with one more. A name already taken gets a number, so saving never replaces an earlier scenario. */
export function addSaved(list: Saved[], name: string, s: string): Saved[] {
  const taken = new Set(list.map((x) => x.name)), want = name.trim();
  let n = want || "Scenario 1";
  for (let i = 2; taken.has(n); i++) n = want ? `${want} ${i}` : `Scenario ${i}`;
  return [...list, { name: n, s }];
}
