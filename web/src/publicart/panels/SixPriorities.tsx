// The Trust handout's six priorities beside the 1989 code, and one project run through both versions.
import { useState } from "react";
import { Card, fmtUsd, Seg, Slider, Toggle } from "../../shared/ui";
import { KIND_LABEL, PRIORITIES, sideBySide, STAFF_STUDY_ITEMS } from "../engine/proposals";
import type { Model } from "../model";
import { usePaps } from "../state";

export function OneProjectCard({ m }: { m: Model }) {
  const { policy } = usePaps();
  const [x, setX] = useState({ eligible: 30e6, fy: 2027, restricted: false });
  const { old, draft } = sideBySide(x, policy, m.data.meta.seed, m.data.cpi.monthly);
  const row = (label: string, a: string, b: string, strong = false) => (
    <tr className="border-t border-ink-700"><th scope="row" className="py-0.5 pr-1 text-left font-normal text-star-300">{label}</th>
      <td className="text-right tabular-nums text-star-300">{a}</td><td className={`text-right tabular-nums ${strong ? "font-semibold text-[#b79cff]" : "text-star-100"}`}>{b}</td></tr>
  );
  return (
    <Card title="One project, side by side" right={<span className="text-[11px] text-star-500">example, not a real project</span>}>
      <Slider label="Eligible construction budget" value={x.eligible / 1e6} min={1} max={60} step={1} format={(v) => `$${v}M`} onChange={(v) => setX({ ...x, eligible: v * 1e6 })} />
      <Seg label="Fiscal year of the example" value={x.fy} onChange={(fy) => setX({ ...x, fy })} options={[2027, 2028, 2030, 2032].map((fy) => ({ value: fy, label: fy === 2027 ? "FY2027 (before indexing)" : `FY${fy}` }))} />
      <Toggle label="Paid from restricted money (grant, bond, enterprise)" checked={x.restricted} onChange={(restricted) => setX({ ...x, restricted })} />
      <table className="mt-1 w-full text-xs">
        <thead className="text-[11px] text-star-500"><tr><th className="text-left font-normal">Same project under</th><th className="text-right font-normal">1989 code</th><th className="text-right font-normal">Trust draft</th></tr></thead>
        <tbody>
          {row("1% of the budget", fmtUsd(old.raw), fmtUsd(draft.raw))}
          {row("Cap that year", fmtUsd(old.cap), fmtUsd(draft.cap))}
          {row("Goes to public art", fmtUsd(old.alloc), fmtUsd(draft.alloc), true)}
          {row("· to the conservation reserve", "none", draft.restricted ? "as the source allows" : fmtUsd(draft.reserve))}
          {row("· left for art", fmtUsd(old.onsite + old.pooled), fmtUsd(draft.restricted ? draft.restrictedSub : draft.onsite + draft.pooled))}
          {row("Cut off by the cap", fmtUsd(old.capped), fmtUsd(draft.capped))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-star-500">{draft.restricted ? "Restricted money: the draft keeps it in its own account, spent only as the source allows. The 1989 code has no separate account."
        : old.capped === 0 ? "Below the 1989 cap, both versions collect the same 1%; the draft moves part of it to conservation." : "The draft uses the cap, indexing and reserve settings above."} The Trust draft is not adopted.</p>
    </Card>
  );
}

export default function SixPriorities() {
  const { setTab, tab } = usePaps();
  return (
    <Card title="The Trust's six priorities" right={<span className="text-[11px] text-star-500">handout, Aug 31 2026</span>}>
      <p className="text-[11px] text-star-500">A discussion draft, not adopted law. City staff and the City Attorney would write any ordinance.</p>
      {PRIORITIES.map((p) => (
        <details key={p.n} className="mt-1 rounded-lg border border-ink-700 px-2 py-1 text-xs">
          <summary className="cursor-pointer text-star-100">{p.n}. {p.title}
            <span className={`ml-2 rounded px-1 text-[10px] ${p.kind === "clarifies" ? "bg-ink-800 text-star-300" : "bg-[#b79cff]/15 text-[#b79cff]"}`}>{KIND_LABEL[p.kind]}</span></summary>
          <dl className="mt-1 space-y-1 text-star-300">
            <div><dt className="text-[10px] uppercase tracking-wide text-star-500">1989 code</dt><dd>{p.code1989}</dd></div>
            <div><dt className="text-[10px] uppercase tracking-wide text-star-500">Trust draft · {p.sections}</dt><dd>{p.draft}</dd></div>
            <div><dt className="text-[10px] uppercase tracking-wide text-star-500">In this app</dt><dd>{p.shown}
              {p.tab && p.tab !== tab && <button className="ml-1 text-[#b79cff] underline" onClick={() => setTab(p.tab!)}>Open</button>}</dd></div>
          </dl>
        </details>
      ))}
      <p className="mt-2 text-[11px] text-star-500">Left for staff and legal study, not part of the draft: {STAFF_STUDY_ITEMS.map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s)).join("; ")} (Staff study tab).</p>
    </Card>
  );
}
