// The Streatery before and after (January demo for the Trust): three matching views with one camera, date and light,
// and a table that keeps the market's crowd apart from what the art itself does.
import { Card, fmtInt, Slider } from "../../shared/ui";
import { yearDays } from "../engine/economics";
import { crossed, DEMO_DATE, DEMO_ID, demoWork, MARKET, PEOPLE_PER_DOT, STREATERY_URL, surroundings, viewOf, type DayCell, type DemoView } from "../engine/streatery";
import { cellIndex } from "../engine/impressions";
import { contextOf, yearRound, type Model } from "../model";
import { proposalArt, usePaps } from "../state";

const VIEWS: { v: DemoView; label: string }[] = [{ v: "street", label: "1 · Street, no new art" }, { v: "art", label: "2 · One illustrative work" }, { v: "market", label: "3 · Work + Saturday market" }];

export default function StreateryPanel({ m }: { m: Model }) {
  const { showDemo, clearDemo, proposals, econ: P, setEcon, setTab, view } = usePaps();
  const seed = m.data.meta.seed, { ctx, days } = contextOf(m.data);
  const has = proposals.some((p) => p.id === DEMO_ID);
  const now = viewOf(!!view, proposals, P.eventDays);
  const w = yearRound(proposalArt(demoWork()), ctx, DEMO_DATE.y), a = demoWork();
  const flow = m.data.cells.cols.ped[cellIndex(m.data.cells, a.lon, a.lat)];
  const T = crossed(flow, w.stops, w.stops > 0 ? w.dwellMin / w.stops : 0, days, seed, P);
  const S = surroundings(m.data), D = yearDays(P.eventDays, seed);
  const row = (label: string, f: (c: DayCell) => string) => (
    <tr className="border-t border-ink-700"><th scope="row" className="py-0.5 pr-1 text-left font-normal text-star-300">{label}</th>
      {[T.ordinary.without, T.ordinary.with, T.market.without, T.market.with].map((c, i) => <td key={i} className={`text-right tabular-nums ${i % 2 ? "text-[#b79cff]" : "text-star-100"}`}>{f(c)}</td>)}</tr>
  );
  return (
    <div className="space-y-3">
      <Card title="The Streatery, before and after">
        <p className="text-xs text-star-300">SW 1st Avenue from SW 2nd Street to South Main Street is now a pedestrian-only street (<a className="text-glow-400 underline" href={STREATERY_URL} target="_blank" rel="noreferrer">City project page</a>).
          Three views with the same camera, date and light:</p>
        <div className="mt-2 grid gap-1" role="group" aria-label="Streatery views">
          {VIEWS.map((x) => (
            <button key={x.v} onClick={() => showDemo(x.v)} aria-pressed={now === x.v}
              className={`rounded-md px-2 py-1.5 text-left text-sm ${now === x.v ? "bg-[#b79cff] font-semibold text-ink-950" : "bg-ink-800 text-star-100 hover:bg-ink-700"}`}>{x.label}</button>
          ))}
          <button onClick={clearDemo} disabled={!view && !has} className="rounded-md px-2 py-1 text-xs text-star-300 underline disabled:opacity-40">Reset: remove the demo work and market days</button>
        </div>
        {now && <p className="mt-2 text-xs text-star-300"><span className="text-[#5fd6c4]">●</span> Each dot on the street is {PEOPLE_PER_DOT} people passing that Saturday, estimated. The dots are spread along the block; they don't show where people stand.</p>}
        <p className="mt-2 text-[11px] text-star-500">The work is a stand-in shape, not a proposal, an artist's design or a City plan. The City has said a request for proposals for interactive art on this street is coming.</p>
      </Card>
      <Card title="One Saturday, four ways">
        <table className="w-full text-[11px]">
          <thead className="text-star-500">
            <tr><th /><th colSpan={2} className="text-center font-normal">Ordinary Saturday</th><th colSpan={2} className="text-center font-normal">Market Saturday</th></tr>
            <tr><th className="text-left font-normal">People, estimated</th><th className="text-right font-normal">street</th><th className="text-right font-normal">+ art</th><th className="text-right font-normal">street</th><th className="text-right font-normal">+ art</th></tr>
          </thead>
          <tbody>
            {row("Passing by", (c) => fmtInt(c.passing))}
            {row("Stopping at the art", (c) => c.stops.toFixed(1))}
            {row("Minutes spent at it", (c) => fmtInt(c.minutes))}
            {row("New trips for the art", (c) => c.newTrips.toFixed(1))}
          </tbody>
        </table>
        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-star-300">
          <li>The market's effect: about {fmtInt(T.market.without.passing - T.ordinary.without.passing)} more people passing, with or without art.</li>
          <li>The art's effect: {T.ordinary.with.stops.toFixed(1)} stops on an ordinary Saturday, {T.market.with.stops.toFixed(1)} on a market Saturday. It adds no passers-by of its own here.</li>
        </ul>
        <Slider label="Crowd on a market Saturday" value={P.eventCrowd} min={1} max={8} step={0.5} unit="× an ordinary one" onChange={(eventCrowd) => setEcon({ eventCrowd })} hint="Assumption: the City publishes no attendance" />
        <p className="text-[11px] text-star-500">Market: {MARKET.days} {MARKET.label} (<a className="text-glow-400 underline" href={MARKET.url} target="_blank" rel="noreferrer">City news</a>). This scenario's year: {D.weekday} weekdays, {D.weekend} weekend days, {D.event} market days.
          Rebuilding the street, downtown's existing traffic and existing tourism are not credited to the art. <button className="text-[#b79cff] underline" onClick={() => setTab("economics")}>Spending over a year</button></p>
      </Card>
      <Card title="What is counted, and what is not">
        <table className="w-full text-[11px]"><thead className="text-star-500"><tr><th className="text-left font-normal">Vehicles a day, nearby streets</th><th className="text-right font-normal">Per day</th></tr></thead>
          <tbody>
            <tr className="border-t border-ink-700"><th scope="row" className="py-0.5 text-left font-normal text-star-300">The Streatery (pedestrian-only)</th><td className="text-right tabular-nums text-star-100">0</td></tr>
            {S.streets.filter((s) => s.counted).map((s) => <tr key={s.name} className="border-t border-ink-700"><th scope="row" className="py-0.5 text-left font-normal text-star-300">{s.name} · FDOT count</th><td className="text-right tabular-nums text-star-100">{fmtInt(s.aadt)}</td></tr>)}
          </tbody></table>
        <p className="mt-1 text-[11px] text-star-500">People on foot or bike are a separate, rough estimate: about {fmtInt(flow)} a day on this block. No counter stands on the Streatery. The nearest is {S.counter.site}, {fmtInt(S.counter.metres)} m away, with {fmtInt(S.counter.daily)} a day
          (2025 average). On the few streets with a count, the model is typically off by a factor of {m.data.meta.report.pedestrian_model.error.street.typical.toFixed(1)}. Moving dots on the Activity tab are an illustration, not observations.</p>
      </Card>
    </div>
  );
}
