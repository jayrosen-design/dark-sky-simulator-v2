// Economics: a year of visitor spending induced by the proposed works, in low, base and high cases, with nearby sales
// and net new County spending kept apart. AEP6 appears as a per-visit proxy and as context, never as a multiplier.
import { Card, fmtInt, fmtUsd, Slider, Stat } from "../../shared/ui";
import { aep6Context, CASES, yearDays, type Econ, type Segment } from "../engine/economics";
import { contextOf, type Model } from "../model";
import { usePaps } from "../state";

const SEGMENTS: { k: Segment; label: string }[] = [{ k: "resident", label: "Alachua County residents" }, { k: "day", label: "Day visitors" }, { k: "overnight", label: "Overnight visitors" }];

export default function EconomicsPanel({ m }: { m: Model }) {
  const { econ: P, setEcon, highlightField } = usePaps();
  const seed = m.data.meta.seed, E = seed.economics, A = aep6Context(seed), R = m.econ, B = R.base;
  const D = yearDays(P.eventDays, seed), F = contextOf(m.data).days;
  const range = (f: (e: Econ) => number, fmt = fmtInt) => CASES.map((c) => <td key={c} className={`text-right tabular-nums ${c === "base" ? "text-star-100" : "text-star-500"}`}>{fmt(f(R[c]))}</td>);
  const row = (label: string, f: (e: Econ) => number, fmt = fmtInt) => <tr key={label} className="border-t border-ink-700"><th scope="row" className="py-0.5 pr-1 text-left font-normal text-star-300">{label}</th>{range(f, fmt)}</tr>;
  return (
    <div className="space-y-3">
      <Card title="Spending induced by proposed works, per year">
        {m.proposals.length ? (<>
          <div className="grid grid-cols-2 gap-2">
            <Stat id="kpi.visitor" highlight={highlightField === "kpi.visitor"} label="Net new to the County" value={`${fmtUsd(B.netNew)}/yr`} sub={`range ${fmtUsd(R.low.netNew)} – ${fmtUsd(R.high.netNew)}`} />
            <Stat label="Nearby business sales" value={`${fmtUsd(B.nearby)}/yr`} sub={`range ${fmtUsd(R.low.nearby)} – ${fmtUsd(R.high.nearby)}; includes spending moved from elsewhere in the County`} />
          </div>
          <table className="mt-2 w-full text-[11px]">
            <thead className="text-star-500"><tr><th className="text-left font-normal">{m.proposals.length} proposed work{m.proposals.length === 1 ? "" : "s"}</th><th className="text-right font-normal">Low</th><th className="text-right font-normal">Base</th><th className="text-right font-normal">High</th></tr></thead>
            <tbody>
              {row("Stops at the art", (e) => e.stops)}
              {row("· repeat stops by regulars", (e) => e.repeats)}
              {row("· already there, stayed longer", (e) => e.already)}
              {row("New trips made for the art", (e) => e.newTrips)}
              {SEGMENTS.map((s) => row(`Net new, ${s.label}`, (e) => e.segments[s.k].netNew, fmtUsd))}
              {row("Net new County spending", (e) => e.netNew, fmtUsd)}
            </tbody>
          </table>
          <table className="mt-2 w-full text-[11px]">
            <thead className="text-star-500"><tr><th className="text-left font-normal">Lodging (already inside the spending above)</th><th className="text-right font-normal">Low</th><th className="text-right font-normal">Base</th><th className="text-right font-normal">High</th></tr></thead>
            <tbody>{row("Room nights", (e) => e.roomNights, (v) => v.toFixed(1))}{row(`Room rent at $${E.adr.value.toFixed(0)} a night`, (e) => e.lodging, fmtUsd)}{row(`Tourist tax, ${Math.round(E.tdt_rate.value * 100)}% of rent`, (e) => e.tdt, fmtUsd)}</tbody>
          </table>
          <p className="mt-2 text-[11px] text-star-500">Works within 500 ft of each other share their visitors and count once. Low and high set every assumption to its low or high end at the same time, so the
            true value is unlikely to be at either edge.</p>
        </>) : <p className="text-xs text-star-500">Place a work in the Place tab, or open a Streatery view, to estimate what it would bring in.</p>}
      </Card>
      <Card title="Assumptions">
        <Slider label="Event days a year" value={P.eventDays} min={0} max={60} unit=" days" onChange={(eventDays) => setEcon({ eventDays })}
          hint={`The year: ${D.weekday} weekdays, ${D.weekend} weekend days, ${D.event} event days. Weekday and weekend flows are ×${F.weekday.toFixed(2)} and ×${F.weekend.toFixed(2)} the average day at the City's counters`} />
        <Slider label="Crowd on an event day" value={P.eventCrowd} min={1} max={8} step={0.5} unit="× a weekend day" onChange={(eventCrowd) => setEcon({ eventCrowd })}
          hint="Assumption: no attendance is published. The event brings this crowd, so it adds no new art trips" />
        <Slider label="First-time stops that are new trips" value={Math.round(P.incrementalShare * 100)} min={0} max={30} unit="%" onChange={(v) => setEcon({ incrementalShare: v / 100 })} hint={`After removing repeat stops by regulars (${Math.round(E.repeat_share.value * 100)}%)`} />
        <Slider label="Non-local share of visitors" value={Math.round(P.shareNonlocal * 100)} min={5} max={57} unit="%" onChange={(v) => setEcon({ shareNonlocal: v / 100 })} hint="AEP6's 57.3% for ticketed arts events is the upper bound" />
        <Slider label="Spending vs an arts-event attendee" value={Math.round(P.realisation * 100)} min={0} max={100} unit="%" onChange={(v) => setEcon({ realisation: v / 100 })} hint={`AEP6 event figures ($${A.spend_nonlocal} non-local, $${A.spend_local} local) are a proxy: stopping at a sculpture is not attending an event`} />
        <Slider label="Non-local new trips staying overnight" value={Math.round(P.overnightShare * 100)} min={0} max={30} unit="%" onChange={(v) => setEcon({ overnightShare: v / 100 })} />
        <p className="mt-1 text-[11px] text-star-500">Fixed in the seed: {Math.round(E.resident_displacement.value * 100)}% of residents' spending would have happened elsewhere in the County anyway; an extra minute is worth 1/{E.visit_minutes.value} of a visit.
          Destination visits have no local evidence, so they appear only in the high case.</p>
      </Card>
      <Card title="Arts & Economic Prosperity 6: Alachua County (context)">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Arts & culture sector activity" value={fmtUsd(A.total_activity)} sub={`organizations ${fmtUsd(A.organizations)} + audiences ${fmtUsd(A.audiences)}`} />
          <Stat label="Jobs supported" value={fmtInt(A.jobs)} />
          <Stat label="Taxes, local + state + federal" value={fmtUsd(A.tax_total)} sub={`local ${fmtUsd(A.tax_local)} · state ${fmtUsd(A.tax_state)} · federal ${fmtUsd(A.tax_federal)}`} />
          <Stat label="Attendees from outside the county" value={`${(A.share_nonlocal * 100).toFixed(1)}%`} sub={`resident pride ${(A.pride * 100).toFixed(1)}%`} />
        </div>
        <p className="mt-2 text-[11px] text-star-500">Annual, sector-wide figures for arts organizations and events (Americans for the Arts, 2023). They describe the whole sector, so the
          simulator never multiplies capital by them. The often-quoted $20.5 million in taxes is the federal line only.</p>
      </Card>
    </div>
  );
}
