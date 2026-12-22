// The Streatery (SW 1st Ave from SW 2nd St to S Main St, a pedestrian-only street since Nov 2026) as a before-and-after
// demo: the street alone, the same street with one illustrative work, and the work plus the Saturday market. Market and
// art are crossed so each one's effect stands alone: the market brings the crowd, the art brings the stops.
// Same models as the rest of the app; the walking flow is a rough estimate and there is no counter on the street.
import type { Proposal } from "../state";
import type { Pkg, RoadPiece, Seed } from "../types";
import type { DayFactors, EconParams } from "./economics";

export const DEMO_ID = "demo-streatery";
/** Mid-block between SW 1st and SW 2nd Streets. */
export const DEMO_SITE = { lon: -82.32622, lat: 29.65104 };
export const DEMO_VIEW = { lon: -82.32612, lat: 29.65105, zoom: 19.7, pitch: 64, bearing: -72 };
/** A market Saturday, half an hour into market hours and before sunset; every view uses the same date and light. */
export const DEMO_DATE = { y: 2026, mo: 12, d: 19 };
export const DEMO_MINUTES = 16 * 60 + 30;
export const MARKET = { days: 7, label: "Saturdays 4-10 p.m., Nov 21 2026 - Jan 2 2027", url: "https://www.gainesvillefl.gov/News-articles/2026-Downtown-Winter-Market-Series" };
export const STREATERY_URL = "https://www.gainesvillefl.gov/Government-Pages/Government/Departments/Gainesville-Community-Reinvestment-Area/GCRA-Streatery-Project";

export const demoWork = (): Proposal => ({ id: DEMO_ID, ...DEMO_SITE, type: "sculpture", scale: "medium", lit: true, material: "painted_steel", bearing: 180, funding: "grant", seating: true,
  title: "Illustrative work on the Streatery" });

export type DemoView = "street" | "art" | "market";

/** The demo's part of a scenario: the user's own proposals stay, only the demo work comes and goes. */
export const demoState = (v: DemoView, proposals: Proposal[]) => ({
  proposals: [...proposals.filter((p) => p.id !== DEMO_ID), ...(v === "street" ? [] : [demoWork()])], eventDays: v === "market" ? MARKET.days : 0 });

export interface DayCell { passing: number; stops: number; minutes: number; newTrips: number }

/** People at the site on one weekend day, crossing an ordinary Saturday or a market Saturday with and without the work. */
export function crossed(flow: number, stops: number, minutesPerStop: number, days: DayFactors, seed: Seed, P: EconParams) {
  const cell = (market: boolean, art: boolean): DayCell => {
    const k = days.weekend * (market ? P.eventCrowd : 1), s = art ? stops * k : 0;
    return { passing: flow * k, stops: s, minutes: s * minutesPerStop,
      newTrips: art ? stops * days.weekend * (1 - seed.economics.repeat_share.value) * P.incrementalShare : 0 };   // the market's crowd makes no art trips
  };
  return { ordinary: { without: cell(false, false), with: cell(false, true) }, market: { without: cell(true, false), with: cell(true, true) } };
}

/** The view a scenario shows, or null when the demo is not open. */
export const viewOf = (open: boolean, proposals: Proposal[], eventDays: number): DemoView | null =>
  !open ? null : !proposals.some((p) => p.id === DEMO_ID) ? "street" : eventDays > 0 ? "market" : "art";

/** Dot map of one Saturday: one dot per PEOPLE_PER_DOT passing, spread along the pedestrian block. A picture of the
 *  table's "passing by" row, not of where people stand. A bigger crowd keeps the smaller one's dots and adds more. */
export const PEOPLE_PER_DOT = 20;
const BLOCK = { west: -82.3266, east: -82.32501, lat: DEMO_SITE.lat, halfWidth: 0.00005 };   // SW 2nd St to S Main St, about 11 m wide
export const crowdDots = (passing: number): [number, number][] => Array.from({ length: Math.round(passing / PEOPLE_PER_DOT) }, (_, i) =>
  [BLOCK.west + (BLOCK.east - BLOCK.west) * (((i + 1) * 0.7548776662) % 1), BLOCK.lat + BLOCK.halfWidth * (2 * (((i + 1) * 0.5698402910) % 1) - 1)]);

export interface Street { name: string; aadt: number; counted: boolean }

/** Traffic on the streets around the Streatery (the largest daily count on each), and the nearest City walking counter. */
export function surroundings(data: Pkg) {
  const [lon, lat] = [DEMO_SITE.lon, DEMO_SITE.lat], kx = 96800, ky = 110574;
  const near = (p: RoadPiece) => p.coords.some(([x, y]) => Math.hypot((x - lon) * kx, (y - lat) * ky) < 160);
  const by = new Map<string, Street>();
  for (const p of data.roads) {
    if (p.cls >= 8 || !p.name || !near(p)) continue;
    const name = p.name.replace(/^(South|North) Main/, "Main").replace(/Southwest /, "SW ").replace(/Southeast /, "SE ").replace(/Second/, "2nd").replace(/^(West|East) University/, "University");
    if (p.aadt > (by.get(name)?.aadt ?? 0)) by.set(name, { name, aadt: p.aadt, counted: p.fdot });
  }
  const counter = data.counters.features.map((f) => ({ p: f.properties as { site: string; daily: number }, m: Math.hypot((f.geometry.coordinates[0] - lon) * kx, (f.geometry.coordinates[1] - lat) * ky) }))
    .sort((a, b) => a.m - b.m)[0];
  return { streets: [...by.values()].sort((a, b) => b.aadt - a.aadt), counter: { site: counter.p.site, daily: counter.p.daily, metres: Math.round(counter.m) } };
}
