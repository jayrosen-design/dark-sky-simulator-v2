// Everything the panels, KPI strip and brief derive from the data package and the scenario, memoised per input.
import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { skyState, zonedToUtc } from "../shared/sky";
import { GNV_CENTER } from "./constants";
import { conservation } from "./engine/conservation";
import { dayFactors, induced, program, sites, type Case, type DayFactors, type Econ, type SiteInput } from "./engine/economics";
import { coverage, type Equity } from "./engine/equity";
import { impressions, PointIndex, RoadIndex, type Ctx, type Frame, type Impressions } from "./engine/impressions";
import { ledger, type Ledger } from "./engine/ledger";
import { proposalArt, usePaps, type Scenario } from "./state";
import type { Artwork, BgProps, Pkg } from "./types";

const ctxCache = new WeakMap<Pkg, { ctx: Ctx; frame: Frame; bgs: BgProps[]; days: DayFactors }>();

export function contextOf(data: Pkg) {
  let c = ctxCache.get(data);
  if (!c) {
    const g = data.cells.grid, frame: Frame = { west: g.west, south: g.south, kx: g.kx, ky: g.ky };
    c = { frame, ctx: { seed: data.meta.seed, roads: new RoadIndex(data.roads, frame), cells: data.cells, lamps: new PointIndex(data.streetlights, frame) },
      bgs: data.equity.features.map((f) => f.properties as BgProps),
      days: dayFactors(data.counters.features.map((f) => f.properties as Parameters<typeof dayFactors>[0][number]), data.meta.seed) };
    ctxCache.set(data, c);
  }
  return c;
}

/** Sun altitude at the middle of each local hour of a date (Gainesville). */
export function sunByHour(y: number, mo: number, d: number) {
  return Array.from({ length: 24 }, (_, h) => skyState(zonedToUtc(y, mo, d, h * 60 + 30), GNV_CENTER[1], GNV_CENTER[0]).sun.alt);
}

/** A work's stops and dwell on an average day of the year: the mean of the equinoxes and solstices (day length changes how long an unlit work is seen). */
export function yearRound(a: Artwork, ctx: Ctx, year: number): SiteInput {
  const q = [[3, 20], [6, 21], [9, 22], [12, 21]].map(([mo, d]) => impressions(a, ctx, sunByHour(year, mo, d)));
  return { a, stops: q.reduce((s, i) => s + i.stops, 0) / q.length, dwellMin: q.reduce((s, i) => s + i.dwellMin, 0) / q.length };
}

/** City-owned or City-entrusted works, the ones a City Conservation Reserve maintains. */
export const cityOwned = (a: Artwork) => a.provenance === "municipal" || a.provenance === "cra" || a.provenance === "proposed";

export interface Model {
  data: Pkg; arts: Artwork[]; existing: Artwork[]; proposals: Artwork[]; imp: Map<string, Impressions>;
  led: Ledger; led89: Ledger; cons: ReturnType<typeof conservation>; cons89: ReturnType<typeof conservation>;
  eq: Equity; eqBase: Equity;
  econ: Record<Case, Econ>;         // all proposed works together, shared visitors counted once
  econAlone: Map<string, Econ>;     // each proposed work as if it were the only one (these do not add up)
  kpi: { capital: number; capital89: number; reserve: number; reserveIn: number; shortfall: number; dvi: number; dviProposed: number; visitorNew: [number, number, number];
    localTarget: number; localShare: number | null; eastCoverage: number; eastParity: number };
}

type Parts = Pick<Model, "data" | "led" | "led89" | "cons" | "cons89" | "eq"> & { spend: Record<Case, Econ>; code: string; localTarget: number };

/** The headline figures that don't depend on the date. */
function kpis({ data, led, led89, cons, cons89, eq, spend, code, localTarget }: Parts) {
  const known = data.art.filter((a) => a.artist_local === true || a.artist_local === false), draft = code === "draft";
  return {
    capital: led.totals.alloc, capital89: led89.totals.alloc, reserve: draft ? cons.endBalance : 0, reserveIn: led.totals.reserveIn, shortfall: (draft ? cons : cons89).totalShortfall,
    visitorNew: [spend.low.netNew, spend.base.netNew, spend.high.netNew] as [number, number, number], localTarget,
    localShare: known.length ? known.filter((a) => a.artist_local).length / known.length : null, eastCoverage: eq.east.share, eastParity: eq.parity,
  };
}

/** The same figures for a scenario that isn't the one on screen, for the comparison table. */
export function scenarioKpis(data: Pkg, s: Scenario) {
  const seed = data.meta.seed, { ctx, frame, days, bgs } = contextOf(data), works = s.proposals.map(proposalArt);
  const arts = [...data.art.filter((a) => a.status === "existing" || (s.showPlanned && a.status === "planned")), ...works], owned = arts.filter(cityOwned);
  const [led, led89] = [s.policy, { ...s.policy, code: "1989" as const }].map((p) => ledger(data.cip.projects, p, seed, data.cpi.monthly));
  const [cons, cons89] = [led, led89].map((l) => conservation(owned, seed, l.fys, l.years.map((y) => y.reserveIn)));
  return kpis({ data, led, led89, cons, cons89, eq: coverage(data.blocks, bgs, arts, seed, frame), code: s.policy.code, localTarget: s.localTarget,
    spend: program(works.map((a) => yearRound(a, ctx, s.date.y)), frame, days, seed, s.econ) });
}

export function useModel(): Model | null {
  const { data, policy, econ, proposals, showPlanned, date, localTarget } = usePaps(useShallow((s) => ({
    data: s.data, policy: s.policy, econ: s.econ, proposals: s.proposals, showPlanned: s.showPlanned, date: s.date, localTarget: s.localTarget })));
  const sun = useMemo(() => sunByHour(date.y, date.mo, date.d), [date.y, date.mo, date.d]);
  const base = useMemo(() => data ? data.art.filter((a) => a.status === "existing" || (showPlanned && a.status === "planned")) : [], [data, showPlanned]);
  const props = useMemo(() => proposals.map(proposalArt), [proposals]);
  const arts = useMemo(() => [...base, ...props], [base, props]);
  const imp = useMemo(() => {
    const m = new Map<string, Impressions>();
    if (data) { const { ctx } = contextOf(data); for (const a of arts) m.set(a.id, impressions(a, ctx, sun)); }
    return m;
  }, [data, arts, sun]);
  const leds = useMemo(() => data && policy ? [ledger(data.cip.projects, policy, data.meta.seed, data.cpi.monthly),
    ledger(data.cip.projects, { ...policy, code: "1989" }, data.meta.seed, data.cpi.monthly)] : null, [data, policy]);
  const cons = useMemo(() => {
    if (!data || !leds) return null;
    const owned = arts.filter(cityOwned);
    return [conservation(owned, data.meta.seed, leds[0].fys, leds[0].years.map((y) => y.reserveIn)),
      conservation(owned, data.meta.seed, leds[1].fys, leds[1].years.map((y) => y.reserveIn))];
  }, [data, leds, arts]);
  const eqs = useMemo(() => {
    if (!data) return null;
    const { frame, bgs } = contextOf(data);
    return [coverage(data.blocks, bgs, arts, data.meta.seed, frame), coverage(data.blocks, bgs, base, data.meta.seed, frame)];
  }, [data, arts, base]);
  const works = useMemo(() => data ? props.map((a) => yearRound(a, contextOf(data).ctx, date.y)) : [], [data, props, date.y]);
  const ec = useMemo(() => {
    if (!data || !econ) return null;
    const { frame, days } = contextOf(data), seed = data.meta.seed;
    return { all: program(works, frame, days, seed, econ), alone: new Map(works.map((w) => [w.a.id, induced(sites([w], frame, seed)[0], days, seed, econ)])) };
  }, [data, econ, works]);
  if (!data || !leds || !cons || !eqs || !policy || !ec) return null;
  const [led, led89] = leds, [eq, eqBase] = eqs;
  const dvi = arts.reduce((s, a) => s + (imp.get(a.id)?.dvi ?? 0), 0);
  const dviProposed = props.reduce((s, a) => s + (imp.get(a.id)?.dvi ?? 0), 0);
  return {
    data, arts, existing: base, proposals: props, imp, led, led89, cons: cons[0], cons89: cons[1], eq, eqBase, econ: ec.all, econAlone: ec.alone,
    kpi: { ...kpis({ data, led, led89, cons: cons[0], cons89: cons[1], eq, spend: ec.all, code: policy.code, localTarget }), dvi, dviProposed },
  };
}
