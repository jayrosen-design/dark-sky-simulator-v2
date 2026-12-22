import { describe, expect, it } from "vitest";
import { addEcon, aep6Context, CASES, dayFactors, defaultEcon, induced, NO_ECON, program, sites, yearDays, type EconParams, type SiteInput } from "../engine/economics";
import { art, seed, tinyWorld } from "./fixtures";

const { frame } = tinyWorld();
const P = defaultEcon(seed), days = { weekday: 0.95, weekend: 1.125 };
const work = (id: string, stops: number, dx = 0, extra = {}): SiteInput => ({ a: art(id, { scale: "large", lon: -82.325 + dx / frame.kx, ...extra }), stops, dwellMin: stops * 3.5 });
const run = (w: SiteInput[], p: Partial<EconParams> = {}) => program(w, frame, days, seed, { ...P, ...p });

describe("AEP6 context", () => {
  it("uses the verified Alachua figures; the three tax lines total $33,148,133", () => {
    const A = aep6Context(seed);
    expect([A.total_activity, A.jobs, A.tax_total, A.spend_nonlocal, A.spend_local, A.share_nonlocal]).toEqual([189462764, 2992, 33148133, 76.48, 29.26, 0.573]);
  });

  it("never lets a sector total move a project's estimate", () => {
    const bigger = { ...seed, economics: { ...seed.economics, aep6: { ...seed.economics.aep6, value: { ...seed.economics.aep6.value, total_activity: 1e12, audiences: 1e12 } } } };
    expect(program([work("a", 20)], frame, days, bigger, P)).toEqual(run([work("a", 20)]));
  });
});

describe("a year of days", () => {
  it("always has 365, with event days taken from the weekends", () => {
    for (const n of [0, 7, 104, 150, 400]) { const d = yearDays(n, seed); expect(d.weekday + d.weekend + d.event).toBe(365); }
    expect(yearDays(7, seed)).toEqual({ weekday: 261, weekend: 97, event: 7 });
  });

  it("weights weekdays and weekends by the City's counters without changing an ordinary year's total", () => {
    const f = dayFactors([{ daily: 200, weekday: 180, weekend: 250, walkers: true }, { daily: 900, weekday: 100, weekend: 2900, walkers: false }], seed);
    expect(f.weekend / f.weekday).toBeCloseTo(250 / 180, 9);                  // a bikes-only counter is left out
    expect(261 * f.weekday + 104 * f.weekend).toBeCloseTo(365, 9);
    expect(dayFactors([], seed)).toEqual({ weekday: 1, weekend: 1 });
  });

  it("changing one event day changes only that day's extra crowd, and gives the art no new trips", () => {
    const a = run([work("a", 20)], { eventDays: 10 }).base, b = run([work("a", 20)], { eventDays: 11 }).base;
    expect(b.stops - a.stops).toBeCloseTo(20 * days.weekend * (P.eventCrowd - 1), 6);
    expect(b.eventStops - a.eventStops).toBeCloseTo(b.stops - a.stops, 6);
    expect(b.newTrips).toBeCloseTo(a.newTrips, 9);
    expect(b.tdt).toBeCloseTo(a.tdt, 9);
  });
});

describe("induced spending", () => {
  it("splits the year's stops into repeats, new trips and people already there", () => {
    const e = run([work("a", 20)], { eventDays: 7 }).base;
    expect(e.repeats + e.newTrips + e.already).toBeCloseTo(e.stops, 6);
  });

  it("is zero with no added visits, no added dwell and no destination demand", () => {
    const s = { ids: ["a"], stops: 20, minutes: 0, destination: 0 };
    for (const c of ["low", "base"] as const) {
      const e = induced(s, days, seed, { ...P, incrementalShare: 0 }, c);
      expect([e.newTrips, e.nearby, e.netNew, e.roomNights, e.tdt]).toEqual([0, 0, 0, 0, 0]);
    }
    expect(run([])).toEqual({ low: NO_ECON, base: NO_ECON, high: NO_ECON });
  });

  it("counts a duplicate work, or a second work on the same block, once", () => {
    const one = run([work("a", 20)]);
    expect(run([work("a", 20), work("copy", 20)])).toEqual(one);
    expect(run([work("a", 20), work("smaller", 5, 100, { scale: "small" })])).toEqual(one);
    const apart = run([work("a", 20), work("b", 20, 400)]);                    // 400 m apart: two places
    expect(apart.base.netNew).toBeCloseTo(2 * one.base.netNew, 6);
    expect(sites([work("a", 1), work("b", 1, 120), work("c", 1, 240)], frame, seed)).toHaveLength(1);   // a chain of works is one place
  });

  it("uses destination demand only in the high case, in place of new trips and never on top", () => {
    const quiet = run([work("a", 0.001)]), busy = run([work("a", 5000)]);
    expect(quiet.base.newTrips).toBeLessThan(1);
    expect(quiet.high.newTrips).toBe(seed.economics.destination_visits.value.large);
    const e = seed.economics, year = 5000 * (261 * days.weekday + 104 * days.weekend);
    expect(busy.high.newTrips).toBeCloseTo(year * (1 - e.repeat_share.low!) * e.incremental_visit_share.high!, 3);
  });

  it("keeps net new County spending below nearby sales, and the cases in order", () => {
    const r = run([work("a", 20)], { eventDays: 7 });
    for (const c of CASES) expect(r[c].netNew).toBeLessThanOrEqual(r[c].nearby);
    expect(r.base.segments.resident.netNew).toBeCloseTo(r.base.segments.resident.nearby * (1 - seed.economics.resident_displacement.value), 6);
    for (const k of ["stops", "newTrips", "nearby", "netNew", "roomNights", "tdt"] as const) {
      expect(r.low[k]).toBeLessThanOrEqual(r.base[k]);
      expect(r.base[k]).toBeLessThanOrEqual(r.high[k]);
    }
  });

  it("taxes room rent at 5% and never adds lodging or tax to spending", () => {
    const e = run([work("a", 20)], { overnightShare: 0.2 }).base, E = seed.economics;
    expect(e.lodging).toBeCloseTo(e.roomNights * E.adr.value, 6);
    expect(e.tdt).toBeCloseTo(e.lodging * 0.05, 6);
    expect(e.nearby).toBeCloseTo(e.segments.resident.nearby + e.segments.day.nearby + e.segments.overnight.nearby, 6);
    expect(e.nearby).toBeCloseTo(run([work("a", 20)], { overnightShare: 0 }).base.nearby, 6);
  });

  it("adds sites field by field", () => {
    const e = run([work("a", 20)]).base;
    expect(addEcon(e, NO_ECON)).toEqual(e);
    expect(addEcon(e, e).segments.day.nearby).toBeCloseTo(2 * e.segments.day.nearby, 9);
  });
});
