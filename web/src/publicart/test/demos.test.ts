import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { addDays, COMMISSION_EXAMPLE, commissionPaths, daysBetween, GRANT_EXAMPLE, grantDelay } from "../engine/county";
import { defaultEcon } from "../engine/economics";
import { crossed, crowdDots, DEMO_ID, DEMO_SITE, demoState, demoWork, MARKET, PEOPLE_PER_DOT, viewOf } from "../engine/streatery";
import { seed } from "./fixtures";

describe("Streatery views", () => {
  it("add and remove only the demo work, keeping the user's own proposals", () => {
    const mine = { ...demoWork(), id: "mine" };
    expect(demoState("street", [mine, demoWork()])).toEqual({ proposals: [mine], eventDays: 0 });
    expect(demoState("art", [mine]).proposals.map((p) => p.id)).toEqual(["mine", DEMO_ID]);
    expect(demoState("market", [mine, demoWork()])).toEqual({ proposals: [mine, demoWork()], eventDays: MARKET.days });
  });

  it("credit the crowd to the market and the stops to the art", () => {
    const P = defaultEcon(seed), c = crossed(400, 5, 3.5, { weekday: 0.95, weekend: 1.125 }, seed, P);
    expect(c.market.without.passing).toBeCloseTo(c.ordinary.without.passing * P.eventCrowd, 9);
    for (const d of [c.ordinary, c.market]) {
      expect(d.with.passing).toBe(d.without.passing);        // the art moves no one onto the street by itself
      expect([d.without.stops, d.without.minutes, d.without.newTrips]).toEqual([0, 0, 0]);
    }
    expect(c.market.with.newTrips).toBe(c.ordinary.with.newTrips);
    expect(c.market.with.stops).toBeGreaterThan(c.ordinary.with.stops);
  });

  it("draws one dot per 20 people on the block, and a market adds dots without moving the others", () => {
    const small = crowdDots(1765), big = crowdDots(5296);
    expect([small.length, big.length]).toEqual([Math.round(1765 / PEOPLE_PER_DOT), Math.round(5296 / PEOPLE_PER_DOT)]);
    expect(big.slice(0, small.length)).toEqual(small);
    for (const [x, y] of big) { expect(x > -82.3267 && x < -82.325).toBe(true); expect(Math.abs(y - DEMO_SITE.lat) * 110574).toBeLessThan(6); }
    expect(["street", "art", "market"].map((v) => { const s = demoState(v as "street", []); return viewOf(true, s.proposals, s.eventDays); })).toEqual(["street", "art", "market"]);
    expect(viewOf(false, [demoWork()], 7)).toBeNull();
  });

  it("puts no through traffic on the pedestrian street, while Main Street keeps its count", () => {
    const roads = JSON.parse(readFileSync(new URL("../../../public/public-art/data/roads.json", import.meta.url), "utf-8")) as { classes: string[]; rows: [number, string, number, number, number, [number, number][]][] };
    const on = roads.rows.filter((r) => r[1] === "Southwest 1st Avenue" && r[5].every(([x, y]) => x > -82.32665 && x < -82.325 && Math.abs(y - DEMO_SITE.lat) < 0.0002));
    expect(on.length).toBeGreaterThan(0);
    for (const r of on) { expect(roads.classes[r[0]]).toBe("pedestrian"); expect(r[3]).toBe(0); }
    expect(Math.max(...roads.rows.filter((r) => r[1] === "South Main Street").map((r) => r[3]))).toBeGreaterThan(5000);
  });
});

describe("County commission timelines", () => {
  it("with no review and no rework, every path is the original one", () => {
    const [a, b, c] = commissionPaths({ ...COMMISSION_EXAMPLE, reviewDays: 0, reviewHours: 0, reissueWeeks: 0, reissueHours: 0, outreach: 0 });
    for (const p of [b, c]) expect([p.installed, p.deferredWeeks, p.addedCost]).toEqual([a.installed, 0, 0]);
  });

  it("adds the review once and the new call on top, leaves sunk money out, and checks the funding date", () => {
    const [a, b, c] = commissionPaths(COMMISSION_EXAMPLE);
    expect(a.installed).toBe(addDays("2027-01-04", 29 * 7));
    expect(daysBetween(a.installed, b.installed)).toBe(45);
    expect(daysBetween(b.installed, c.installed)).toBe(84);
    expect(b.addedCost).toBe(30 * 55);
    expect(c.addedCost).toBe(30 * 55 + 80 * 55 + 1500);
    expect(commissionPaths({ ...COMMISSION_EXAMPLE, spent: 99999 })[2].addedCost).toBe(c.addedCost);
    expect([a.missesMilestone, c.missesMilestone]).toEqual([false, true]);
  });
});

describe("County grant payments", () => {
  it("a delayed payment that is later released loses nothing; the only cost is interest while covering it", () => {
    for (const delayDays of [0, 30, 60, 90]) {
      const g = grantDelay({ ...GRANT_EXAMPLE, delayDays });
      expect(g.totals.lost).toBe(0);
      expect(g.totals.award).toBe(14000);
      expect(g.rows.reduce((s, r) => s + r.award, 0)).toBe(g.totals.award);
      expect(g.daysToDeadline).toBe(daysBetween("2027-02-01", "2027-09-30") - delayDays);
      expect(g.totals.carrying).toBeLessThan(0.12 * 14000);
    }
    expect(grantDelay({ ...GRANT_EXAMPLE, delayDays: 0 }).totals).toMatchObject({ coveredFirst: 0, carrying: 0, atRisk: 0 });
    expect(grantDelay({ ...GRANT_EXAMPLE, delayDays: 90 }).totals.atRisk).toBeGreaterThan(grantDelay({ ...GRANT_EXAMPLE, delayDays: 30 }).totals.atRisk);
  });

  it("treats cancellation as a separate case that loses the whole award", () => {
    const g = grantDelay({ ...GRANT_EXAMPLE, cancelled: true });
    expect([g.paid, g.totals.lost]).toEqual([null, 14000]);
  });
});
