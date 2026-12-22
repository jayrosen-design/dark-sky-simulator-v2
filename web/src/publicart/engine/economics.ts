// Visitor spending induced by proposed artworks over a year (TRD Module 4; JAY-19), built bottom-up so it cannot borrow
// AEP6's sector totals. The rules that keep it honest:
//  - The year is 261 weekdays + 104 weekend days, weighted by the City's own counters; event days replace
//    weekend days, so no day counts twice. An event's extra crowd is credited to the event: it makes no new art trips.
//  - A stop is a repeat by a regular passer-by, a new trip made for the work, or a stop by someone already there.
//    Only new trips bring a whole visit's spending; every other stop adds only its minutes.
//  - Works within 500 ft of each other share their visitors: a cluster counts the busiest work, not the sum.
//  - Destination visits have no local evidence: high case only, and in place of new trips rather than added to them.
//  - Residents mostly move spending around the County (displacement), so nearby sales and net new County spending are
//    separate lines. Lodging and its 5% tax are shown beside spending, never added: AEP6's average includes lodging.
// Spending per visit is an AEP6 arts-event figure used as a proxy. Planning estimates.
import type { Artwork, Scale, Seed } from "../types";
import { toM, type Frame } from "./impressions";

export type Case = "low" | "base" | "high";
export const CASES: Case[] = ["low", "base", "high"];

export interface EconParams { shareNonlocal: number; incrementalShare: number; realisation: number; overnightShare: number; eventDays: number; eventCrowd: number }

export const defaultEcon = (seed: Seed): EconParams => ({
  shareNonlocal: seed.economics.share_nonlocal.value, incrementalShare: seed.economics.incremental_visit_share.value,
  realisation: seed.economics.realisation.value, overnightShare: seed.economics.overnight_share.value,
  eventDays: 0, eventCrowd: seed.economics.event_crowd.value,
});

export const CLUSTER_M = 152.4;   // 500 ft

/** Days of each kind in a year. Event days come out of the weekend days first, then weekdays: always 365 in all. */
export function yearDays(eventDays: number, seed: Seed) {
  const { weekday, weekend } = seed.economics.days.value;
  const event = Math.max(0, Math.min(weekday + weekend, Math.round(eventDays)));
  const fromWeekend = Math.min(weekend, event);
  return { weekday: weekday - (event - fromWeekend), weekend: weekend - fromWeekend, event };
}

export interface DayFactors { weekday: number; weekend: number }

/** Weekday and weekend flow relative to the average day at every City counter that counts walkers, scaled so an ordinary year averages 1. */
export function dayFactors(counters: { daily: number; weekday: number; weekend: number; walkers: boolean }[], seed: Seed): DayFactors {
  const c = counters.filter((x) => x.walkers && x.daily > 0), D = seed.economics.days.value;
  const sum = (k: "weekday" | "weekend") => c.reduce((s, x) => s + x[k], 0);
  const mean = (D.weekday * sum("weekday") + D.weekend * sum("weekend")) / (D.weekday + D.weekend);
  return mean > 0 ? { weekday: sum("weekday") / mean, weekend: sum("weekend") / mean } : { weekday: 1, weekend: 1 };
}

/** One place: a work, or a cluster of works sharing their passers-by. Stops are per average day; minutes are per stop. */
export interface Site { ids: string[]; stops: number; minutes: number; destination: number }
export interface SiteInput { a: Pick<Artwork, "id" | "lon" | "lat" | "scale">; stops: number; dwellMin: number }

/** Join works within 500 ft (directly or through each other) into sites. */
export function sites(works: SiteInput[], f: Frame, seed: Seed): Site[] {
  const xy = works.map((w) => toM(f, w.a.lon, w.a.lat)), group = works.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  xy.forEach((p, i) => xy.slice(0, i).forEach((q, j) => { if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= CLUSTER_M) group[root(i)] = root(j); }));
  const out = new Map<number, Site>();
  works.forEach((w, i) => {
    const s = out.get(root(i)) ?? { ids: [], stops: 0, minutes: 0, destination: 0 };
    s.ids.push(w.a.id);
    s.stops = Math.max(s.stops, w.stops);
    s.minutes = Math.max(s.minutes, w.stops > 0 ? w.dwellMin / w.stops : 0);
    s.destination = Math.max(s.destination, seed.economics.destination_visits.value[w.a.scale as Scale]);
    out.set(root(i), s);
  });
  return [...out.values()];
}

export type Segment = "resident" | "day" | "overnight";
export interface Econ {
  stops: number; eventStops: number;                       // stops in the year; those owed to an event's extra crowd
  repeats: number; newTrips: number; already: number;      // the year's stops split three ways, plus destination trips in newTrips
  addedMinutes: number;
  segments: Record<Segment, { trips: number; nearby: number; netNew: number }>;
  nearby: number; netNew: number;                          // $ a year near the work; of it, new to Alachua County
  roomNights: number; lodging: number; tdt: number;        // shown beside spending, already inside the AEP6 average
}

/** The assumptions behind one case: the sliders at base, each factor's published low or high end otherwise. */
function factors(seed: Seed, P: EconParams, c: Case) {
  const E = seed.economics;
  const pick = (base: number, v: { value: number; low?: number; high?: number }) =>
    c === "base" ? base : c === "low" ? Math.min(base, v.low ?? v.value) : Math.max(base, v.high ?? v.value);
  const inverse = (v: { value: number; low?: number; high?: number }) => (c === "base" ? v.value : c === "low" ? v.high ?? v.value : v.low ?? v.value);
  return { nonlocal: pick(P.shareNonlocal, E.share_nonlocal), fresh: pick(P.incrementalShare, E.incremental_visit_share), realisation: pick(P.realisation, E.realisation),
    overnight: pick(P.overnightShare, E.overnight_share), crowd: pick(P.eventCrowd, E.event_crowd),
    repeat: inverse(E.repeat_share), visitMin: inverse(E.visit_minutes), displaced: inverse(E.resident_displacement), destination: c === "high" ? 1 : 0 };
}

/** A year of induced spending at one site. */
export function induced(s: Site, days: DayFactors, seed: Seed, P: EconParams, c: Case = "base"): Econ {
  const E = seed.economics, A = E.aep6.value, F = factors(seed, P, c), D = yearDays(P.eventDays, seed);
  const ordinary = s.stops * (D.weekday * days.weekday + (D.weekend + D.event) * days.weekend);
  const eventStops = s.stops * D.event * days.weekend * Math.max(0, F.crowd - 1);
  const stops = ordinary + eventStops;
  const first = ordinary * (1 - F.repeat), fromStops = first * F.fresh;
  const newTrips = Math.max(fromStops, s.destination * F.destination);
  const lingering = stops - fromStops;                      // everyone who stops but was there anyway
  const addedMinutes = lingering * s.minutes;
  const visitsWorth = addedMinutes / F.visitMin;            // their extra minutes, in whole-visit equivalents
  const share: Record<Segment, number> = { resident: 1 - F.nonlocal, day: F.nonlocal * (1 - F.overnight), overnight: F.nonlocal * F.overnight };
  // Overnight stays are credited only to new trips; lingering non-residents are day visitors here.
  const lingerShare: Record<Segment, number> = { resident: 1 - F.nonlocal, day: F.nonlocal, overnight: 0 };
  const segments = {} as Econ["segments"];
  for (const k of ["resident", "day", "overnight"] as const) {
    const perVisit = (k === "resident" ? A.spend_local : A.spend_nonlocal) * F.realisation;
    const nearby = (newTrips * share[k] + visitsWorth * lingerShare[k]) * perVisit;
    segments[k] = { trips: newTrips * share[k], nearby, netNew: k === "resident" ? nearby * (1 - F.displaced) : nearby };
  }
  const sum = (f: (x: Econ["segments"][Segment]) => number) => f(segments.resident) + f(segments.day) + f(segments.overnight);
  const roomNights = segments.overnight.trips / E.persons_per_room.value, lodging = roomNights * E.adr.value;
  return { stops, eventStops, repeats: ordinary * F.repeat, newTrips, already: first - fromStops + eventStops, addedMinutes, segments,
    nearby: sum((x) => x.nearby), netNew: sum((x) => x.netNew), roomNights, lodging, tdt: lodging * E.tdt_rate.value };
}

export const NO_ECON: Econ = { stops: 0, eventStops: 0, repeats: 0, newTrips: 0, already: 0, addedMinutes: 0, nearby: 0, netNew: 0, roomNights: 0, lodging: 0, tdt: 0,
  segments: { resident: { trips: 0, nearby: 0, netNew: 0 }, day: { trips: 0, nearby: 0, netNew: 0 }, overnight: { trips: 0, nearby: 0, netNew: 0 } } };

export function addEcon(a: Econ, b: Econ): Econ {
  const seg = (k: Segment) => ({ trips: a.segments[k].trips + b.segments[k].trips, nearby: a.segments[k].nearby + b.segments[k].nearby, netNew: a.segments[k].netNew + b.segments[k].netNew });
  const num = (k: Exclude<keyof Econ, "segments">) => a[k] + b[k];
  return { stops: num("stops"), eventStops: num("eventStops"), repeats: num("repeats"), newTrips: num("newTrips"), already: num("already"), addedMinutes: num("addedMinutes"),
    nearby: num("nearby"), netNew: num("netNew"), roomNights: num("roomNights"), lodging: num("lodging"), tdt: num("tdt"),
    segments: { resident: seg("resident"), day: seg("day"), overnight: seg("overnight") } };
}

/** All proposed works together, clustered so shared visitors count once, in the low, base and high cases. */
export function program(works: SiteInput[], f: Frame, days: DayFactors, seed: Seed, P: EconParams): Record<Case, Econ> {
  const S = sites(works, f, seed);
  const total = (c: Case) => S.map((s) => induced(s, days, seed, P, c)).reduce(addEcon, NO_ECON);
  return { low: total("low"), base: total("base"), high: total("high") };
}

/** AEP6 Alachua County context (sector-wide, annual; not a project multiplier). */
export function aep6Context(seed: Seed) {
  const A = seed.economics.aep6.value;
  return { ...A, tax_total: A.tax_local + A.tax_state + A.tax_federal };
}
