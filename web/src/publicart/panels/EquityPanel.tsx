// Equity: who lives within half a mile (straight line) of public art, whom proposed works would newly reach, and where
// pooled funds would close the biggest gaps. Proximity only: it says nothing about the walking route.
import { useState } from "react";
import { Card, fmtInt, fmtUsd, Slider, Stat } from "../../shared/ui";
import { suggestSites, type Cov, type Suggestion } from "../engine/equity";
import { contextOf, type Model } from "../model";
import { usePaps } from "../state";

const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function EquityPanel({ m, onSuggest }: { m: Model; onSuggest: (s: Suggestion[]) => void }) {
  const { addProposal, highlightField } = usePaps();
  const seed = m.data.meta.seed;
  const pooled = m.led.totals.pooledIn;
  const avg = seed.policy.avg_commission.value;
  const [k, setK] = useState(Math.max(1, Math.min(6, Math.floor(pooled / avg) || 3)));
  const [sugs, setSugs] = useState<Suggestion[] | null>(null);
  const run = () => {
    const { bgs } = contextOf(m.data);
    const s = suggestSites(m.data.cells, m.data.blocks, bgs, m.eq.covered, seed, k);
    setSugs(s);
    onSuggest(s);
  };
  const row = (label: string, now: Cov, base: Cov) => (
    <tr className="border-t border-ink-700"><th scope="row" className="py-0.5 pr-1 text-left font-normal text-star-300">{label}<span className="block text-[10px] text-star-500">of {fmtInt(now.pop)} residents</span></th>
      <td className="text-right tabular-nums">{pct(base.share)}<span className="block text-[10px] text-star-500">{fmtInt(base.covered)}</span></td>
      <td className="text-right tabular-nums text-star-100">{pct(now.share)}<span className="block text-[10px] text-star-500">{fmtInt(now.covered)}</span></td>
      <td className="text-right tabular-nums text-[#b79cff]">{m.proposals.length ? `+${fmtInt(now.covered - base.covered)}` : "—"}</td></tr>
  );
  const newly = m.eq.city.covered - m.eqBase.city.covered;
  const minutes = m.proposals.reduce((s, a) => s + (m.imp.get(a.id)?.dwellMin ?? 0), 0);
  return (
    <div className="space-y-3">
      <Card title="Residents within half a mile of public art">
        <p className="text-xs text-star-300">Share of residents (2020 Census blocks, City of Gainesville only) living within half a mile of a work on the map, in a straight line. It does not mean there is
          an accessible walking route. Low-income: block groups with median household income under {Math.round(seed.equity.low_income_ratio.value * 100)}% of Alachua County's ({fmtUsd(m.data.meta.data.county_mhi)}, {m.data.meta.data.acs_release}). East Gainesville: inside city limits, east of Main Street.</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat id="kpi.east" highlight={highlightField === "kpi.east"} label="East Gainesville" value={pct(m.eq.east.share)} sub={`${fmtInt(m.eq.east.covered)} of ${fmtInt(m.eq.east.pop)} residents`} />
          <Stat label="Parity with citywide" value={m.eq.parity.toFixed(2)} sub="1.00 = same share as the city overall" />
        </div>
        <table className="mt-2 w-full text-[11px]"><thead className="text-star-500"><tr><th className="text-left font-normal">Residents within ½ mile</th><th className="text-right font-normal">Without proposals</th><th className="text-right font-normal">With proposals</th><th className="text-right font-normal">Newly reached</th></tr></thead>
          <tbody>{row("Citywide", m.eq.city, m.eqBase.city)}{row("Low-income block groups", m.eq.low, m.eqBase.low)}{row("East Gainesville", m.eq.east, m.eqBase.east)}</tbody></table>
        <p className="mt-1 text-[11px] text-star-500">Each resident counts once, however many works are nearby.{m.proposals.length > 0 && newly === 0 ? " The proposed works reach no one new: this area already has art within half a mile. Their value is in the other outcomes below." : ""}</p>
      </Card>
      <Card title="What this can and cannot show">
        <table className="w-full text-[11px]"><tbody>
          <tr className="align-top"><th scope="row" className="w-20 py-1 pr-2 text-left font-semibold text-star-100">Observed</th><td className="py-1 text-star-300">Residents (2020 Census), household income (ACS), people counted on foot or bike at 24 places (City counters and state short-term counts).</td></tr>
          <tr className="border-t border-ink-700 align-top"><th scope="row" className="py-1 pr-2 text-left font-semibold text-star-100">Estimated</th><td className="py-1 text-star-300">Residents within half a mile; people passing and stopping.{m.proposals.length ? ` Proposed works: about ${fmtInt(minutes)} minutes of free viewing a day.` : ""}</td></tr>
          <tr className="border-t border-ink-700 align-top"><th scope="row" className="py-1 pr-2 text-left font-semibold text-star-100">Not measured</th><td className="py-1 text-star-300">Accessible routes and sightlines, pride or belonging, and whether residents feel a work reflects local history. Those need a site check and residents' own answers.</td></tr>
        </tbody></table>
        <p className="mt-1 text-[11px] text-star-500">East Gainesville here is everything inside the city east of Main Street, a simplification; the City's reinvestment area (GCRA) is the dashed line on the map. Low income follows HUD's 80% rule,
          applied to block groups. Both definitions are open for the Trust to confirm.</p>
      </Card>
      <Card title="Where pooled funds could go">
        <p className="text-xs text-star-300">The draft lets the Trust weigh visibility, access and geographic distribution (Sec. 5.5-4(1)(e)). This ranks places people pass by how many
          residents without nearby art they would reach (65% of the score; low-income residents and East Gainesville residents count double, and people who are both count triple) and by how many people pass (35%).
          The pool holds {fmtUsd(pooled)} over the horizon, about {Math.floor(pooled / avg)} commission{Math.floor(pooled / avg) === 1 ? "" : "s"} at {fmtUsd(avg)}.</p>
        <Slider label="Places to suggest" value={k} min={1} max={10} onChange={setK} />
        <button onClick={run} className="w-full rounded-md bg-ink-800 px-2 py-1.5 text-sm text-star-100 hover:bg-ink-700">Suggest places</button>
        {sugs && (
          <ol className="mt-2 space-y-1 text-xs">
            {sugs.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 text-right text-[#b79cff]">{i + 1}.</span>
                <span className="flex-1 text-star-300">reaches {fmtInt(s.gain)} weighted residents · {fmtInt(s.vis)} reference impressions/day</span>
                <button className="rounded bg-ink-800 px-1.5 py-0.5 text-[11px] hover:bg-ink-700" onClick={() => addProposal(s.lon, s.lat)}>Add work</button>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
