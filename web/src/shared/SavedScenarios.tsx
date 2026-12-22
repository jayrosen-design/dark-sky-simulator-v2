// Save the current settings under a name, open them again, and compare the saved ones with each other in one table.
import { useMemo, useState } from "react";
import { addSaved, readSaved, writeSaved, type Saved } from "./scenarios";
import { Card } from "./ui";

export interface Figure { label: string; value: string }
export interface Column { name: string; figures: Figure[] }

export default function SavedScenarios({ app, data, encode, open, href, now, work, note }: {
  app: string;
  data: unknown;                            // what `work` reads besides the text: when it changes, the figures are worked out again
  encode: () => string;                     // the current settings, as a link carries them
  open: (s: string) => void;
  href: (s: string) => string;
  now: Column[];                            // columns that are always there, e.g. today and the current settings
  work: (s: string) => { figures: Figure[]; says: string; when?: string } | null;   // null if the saved text can't be read; `when` follows the name in the table
  note?: string;
}) {
  const [list, setList] = useState<Saved[]>(() => readSaved(app));
  const [name, setName] = useState(""), [says, setSays] = useState(""), [gone, setGone] = useState<Saved | null>(null);
  // A damaged entry must not take the panel, and its Remove button, down with it.
  const worked = useMemo(() => list.map((x) => { try { return { ...x, w: work(x.s) }; } catch { return { ...x, w: null }; } }), [list, data]); // eslint-disable-line react-hooks/exhaustive-deps
  // Read again before each change: the app may be open in another tab.
  const change = (f: (l: Saved[]) => Saved[]) => {
    const next = f(readSaved(app)), ok = writeSaved(app, next);
    setList(next);
    return { next, ok };
  };
  const save = () => {
    const { next, ok } = change((l) => addSaved(l, name, encode()));
    setName(""); setGone(null);
    setSays(`Saved as "${next[next.length - 1].name}".${ok ? "" : " This browser won't keep it after the page closes: copy its link."}`);
  };
  const remove = (x: Saved) => { change((l) => l.filter((y) => y.name !== x.name)); setGone(x); setSays(`Removed "${x.name}".`); };
  const columns: Column[] = [...now, ...worked.flatMap((x) => (x.w ? [{ name: x.name + (x.w.when ?? ""), figures: x.w.figures }] : []))];
  const small = "rounded bg-ink-800 px-2 py-0.5 text-[11px] text-star-300 hover:bg-ink-700";
  return (
    <Card title="Save and compare">
      <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); save(); }}>
        <input value={name} onChange={(ev) => setName(ev.target.value)} maxLength={40} placeholder="Name these settings" aria-label="Name for the current settings"
          className="min-w-0 flex-1 rounded-md border border-ink-600 bg-ink-950 px-2 py-1 text-xs text-star-100 placeholder:text-star-500" />
        <button type="submit" className="rounded-md bg-ink-700 px-3 py-1 text-xs hover:bg-ink-600">Save</button>
      </form>
      <p role="status" className="mt-1 min-h-4 text-[11px] text-star-300">{says}{gone && <>{" "}<button className="underline" onClick={() => { change((l) => [...l, gone]); setGone(null); setSays(""); }}>Undo</button></>}</p>
      {worked.length > 0 && (
        <ul className="space-y-2 text-xs">
          {worked.map((x) => (
            <li key={x.name} className="border-t border-ink-700 pt-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-auto font-semibold text-star-100">{x.name}</span>
                {x.w && <button className={small} onClick={() => { open(x.s); setSays(`Opened "${x.name}".`); setGone(null); }} aria-label={`Open ${x.name}`}>Open</button>}
                {x.w && <button className={small} onClick={() => { void navigator.clipboard?.writeText(href(x.s)); setSays(`Link to "${x.name}" copied.`); setGone(null); }} aria-label={`Copy the link to ${x.name}`}>Copy link</button>}
                <button className={small} onClick={() => remove(x)} aria-label={`Remove ${x.name}`}>Remove</button>
              </div>
              <p className="text-[11px] text-star-500">{x.w ? x.w.says : "These settings can't be read any more."}</p>
            </li>
          ))}
        </ul>
      )}
      {worked.length > 0 && (
        <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Scenarios compared">
          <table className="text-xs">
            <thead><tr className="align-bottom text-star-500"><th className="pr-2 text-left font-normal" />{columns.map((c, i) => <th key={i} scope="col" className="min-w-14 max-w-24 px-1.5 text-right font-normal">{c.name}</th>)}</tr></thead>
            <tbody>
              {columns[0].figures.map((f, r) => (
                <tr key={f.label} className="border-t border-ink-700">
                  <th scope="row" className="sticky left-0 min-w-24 bg-ink-900 py-1 pr-2 text-left font-normal text-star-300">{f.label}</th>
                  {columns.map((c, i) => <td key={i} className="whitespace-nowrap px-1.5 text-right tabular-nums text-star-100">{c.figures[r].value}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-1 text-[11px] text-star-500">Kept in this browser only. To send one to somebody, copy its link.{note && worked.length > 0 ? ` ${note}` : ""}</p>
    </Card>
  );
}
