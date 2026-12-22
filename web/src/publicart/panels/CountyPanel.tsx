// County cases for the Arts Council (January demo): a commission's calendar under a review, and late grant payments.
// Example arithmetic only. City Chapter 5.5 figures never enter this tab, and it draws no legal conclusions.
import { useState } from "react";
import { Card, fmtUsd, Seg, Slider, Stat, Toggle } from "../../shared/ui";
import { COMMISSION_EXAMPLE, commissionPaths, GRANT_EXAMPLE, grantDelay } from "../engine/county";

const LAW_URL = "https://www.flsenate.gov/Session/Bill/2026/1134/BillText/er/HTML";
const BRIEFING_URL = "https://alachuachronicle.com/beyond-bad-alachua-county-commission-discusses-anti-diversity-law/";
const GRANT_URL = "https://www.alachuacounty.us/News/Article/Pages/Art-Grant-Applications-Now-Open2026.aspx";
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="flex items-center justify-between gap-2 py-1 text-xs text-star-300">{label}
    <input type="date" value={value} onChange={(ev) => ev.target.value && onChange(ev.target.value)} className="rounded bg-ink-800 px-1 py-0.5 text-star-100 [color-scheme:dark]" /></label>;
}

export default function CountyPanel() {
  const [c, setC] = useState(COMMISSION_EXAMPLE);
  const [g, setG] = useState(GRANT_EXAMPLE);
  const paths = commissionPaths(c), G = grantDelay(g);
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-amber-400/60 bg-amber-400/10 p-2 text-xs text-amber-400">
        Example arithmetic, not County records. Every number on this tab is an assumption you can change. It does not say whether a hold is required, allowed or lawful, and it does not use the City's Chapter 5.5 rules.
      </div>
      <Card title="A commission under review: three timelines">
        <table className="w-full text-xs">
          <thead className="text-[11px] text-star-500"><tr><th className="text-left font-normal">Path</th><th className="text-right font-normal">Installed</th><th className="text-right font-normal">Weeks later</th><th className="text-right font-normal">Added cost</th></tr></thead>
          <tbody>{paths.map((p) => (
            <tr key={p.key} className="border-t border-ink-700"><th scope="row" className="py-1 pr-1 text-left font-normal text-star-300">{p.label}{p.missesMilestone && <span className="block text-[10px] text-amber-400">after the funding date, {day(c.milestone)}</span>}</th>
              <td className="text-right tabular-nums text-star-100">{day(p.installed)}</td><td className="text-right tabular-nums">{p.deferredWeeks ? p.deferredWeeks.toFixed(1) : "0"}</td><td className="text-right tabular-nums">{fmtUsd(p.addedCost)}</td></tr>
          ))}</tbody>
        </table>
        <p className="mt-1 text-[11px] text-star-500">"Weeks later" is how long the public waits for the work. The commission itself is not lost on any path; the added cost is staff time and repeated outreach.
          Already spent on the first call ({fmtUsd(c.spent)}) stays spent either way and is not counted as an added cost.</p>
        <details className="mt-1 text-xs"><summary className="cursor-pointer text-[#b79cff]">Change the assumptions</summary>
          <DateField label="Work would start" value={c.start} onChange={(start) => setC({ ...c, start })} />
          <DateField label="Funding date the work must meet" value={c.milestone} onChange={(milestone) => setC({ ...c, milestone })} />
          <Slider label="Review" value={c.reviewDays} min={0} max={180} step={5} unit=" days" onChange={(reviewDays) => setC({ ...c, reviewDays })} />
          <Slider label="Staff hours on the review" value={c.reviewHours} min={0} max={200} step={5} unit=" h" onChange={(reviewHours) => setC({ ...c, reviewHours })} />
          <Slider label="Selecting again after a new call" value={c.reissueWeeks} min={0} max={30} unit=" weeks" onChange={(reissueWeeks) => setC({ ...c, reissueWeeks })} />
          <Slider label="Staff hours repeated for a new call" value={c.reissueHours} min={0} max={300} step={5} unit=" h" onChange={(reissueHours) => setC({ ...c, reissueHours })} />
          <Slider label="Outreach repeated" value={c.outreach} min={0} max={10000} step={250} unit=" $" onChange={(outreach) => setC({ ...c, outreach })} />
          <Slider label="Loaded staff cost" value={c.rate} min={25} max={120} step={5} unit=" $/h" onChange={(rate) => setC({ ...c, rate })} />
          <Slider label="Contract, design, fabrication and installation" value={c.contractWeeks + c.designWeeks + c.fabricationWeeks + c.installWeeks} min={13} max={60} unit=" weeks" onChange={(v) => setC({ ...c, fabricationWeeks: v - c.contractWeeks - c.designWeeks - c.installWeeks })} />
          <Slider label="Already spent on the first call" value={c.spent} min={0} max={20000} step={500} unit=" $" onChange={(spent) => setC({ ...c, spent })} />
        </details>
      </Card>
      <Card title="A late grant payment">
        <p className="mb-2 text-[11px] text-star-500">A grant has six steps: recommendation, award, signed agreement, allowable expense, reimbursement request, payment. This example moves only the last one.</p>
        <Seg label="Payment delay" value={g.delayDays} onChange={(delayDays) => setG({ ...g, delayDays, cancelled: false })} options={[0, 30, 60, 90].map((v) => ({ value: v, label: v ? `${v} days late` : "On time" }))} />
        <Toggle label="Separate case: the grant is cancelled" checked={g.cancelled} onChange={(cancelled) => setG({ ...g, cancelled })} />
        <div className="mt-1 grid grid-cols-2 gap-2">
          <Stat label="Recipients cover first" value={fmtUsd(G.totals.coveredFirst)} sub={`${G.totals.atRisk} of ${G.rows.length} activities due before payment`} />
          <Stat label="Days left to report" value={G.daysToDeadline ?? "—"} sub={`reports and reimbursements due ${day(g.deadline)}`} />
          <Stat label="Interest while waiting" value={fmtUsd(G.totals.carrying)} sub={`at ${Math.round(g.borrowRate * 100)}% a year; the amount borrowed is repaid, so it is not a cost`} />
          <Stat label="Award money lost" value={fmtUsd(G.totals.lost)} sub={g.cancelled ? "cancelled" : "a late payment is still paid"} />
        </div>
        <table className="mt-2 w-full text-[11px]"><thead className="text-star-500"><tr><th className="text-left font-normal">Example recipient</th><th className="text-right font-normal">Award</th><th className="text-right font-normal">Pays for activity</th><th className="text-right font-normal">Days uncovered</th></tr></thead>
          <tbody>{G.rows.map((r, i) => <tr key={r.id} className="border-t border-ink-700"><th scope="row" className="py-0.5 text-left font-normal text-star-300">{r.id}</th><td className="text-right tabular-nums">{fmtUsd(r.award)}</td>
            <td className="text-right tabular-nums">{day(g.recipients[i].spentBy)}</td><td className={`text-right tabular-nums ${r.atRisk ? "text-amber-400" : ""}`}>{r.gapDays}</td></tr>)}
            <tr className="border-t border-ink-600 text-star-100"><th scope="row" className="py-0.5 text-left font-semibold">Total</th><td className="text-right tabular-nums">{fmtUsd(G.totals.award)}</td><td /><td /></tr></tbody></table>
        <DateField label="On-time payment date" value={g.onTime} onChange={(onTime) => setG({ ...g, onTime })} />
        <p className="text-[11px] text-star-500">The <a className="text-glow-400 underline" href={GRANT_URL} target="_blank" rel="noreferrer">County's FY27 announcement</a> gives the maximum awards used here ($3,000; $5,000 for small cities), funds available Oct 1 2026 to Sep 30 2027, and reports and reimbursements due
          Sep 30 2027. Recipients, dates and the payment schedule are invented; ask the County how and when payments are made.</p>
      </Card>
      <Card title="Questions the new state law raises" right={<span className="text-[11px] text-star-500">read Dec 21 2026</span>}>
        <p className="text-xs text-star-300"><a className="text-glow-400 underline" href={LAW_URL} target="_blank" rel="noreferrer">Chapter 2026-43</a> takes effect January 1, 2027. Its text separates several steps, so for each hold it helps to ask staff or counsel:</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-star-300">
          <li>Which step is on hold: the board's recommendation, the County's approval, the contract, a renewal, or a payment?</li>
          <li>Which section applies, and when was the contract signed or renewed?</li>
          <li>Is there something the recipient can sign or change to clear it, and who can release it?</li>
        </ul>
        <p className="mt-1 text-[11px] text-star-500">County staff told commissioners on Dec 7 2026 that grant and contract recipients must certify before an award (<a className="text-glow-400 underline" href={BRIEFING_URL} target="_blank" rel="noreferrer">press report</a>, which does not mention arts grants).
          No answers about any specific hold were available when this was written, so none are shown. The dated reading note, with the statute's words, is in the project's documentation.</p>
      </Card>
    </div>
  );
}
