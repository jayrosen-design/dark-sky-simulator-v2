// Planet positions against events with known dates, and the star list against known stars.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { eqUnit, planetPositions, precession, sunPosition } from "../sky";
import { decodeStars, starTint } from "../stars";

const at = (ms: number, name: string) => planetPositions(ms).find((p) => p.name === name)!;
const apart = (a: { ra: number; dec: number }, b: { ra: number; dec: number }) => (Math.acos(Math.min(1, eqUnit(a.ra, a.dec).reduce((s, v, i) => s + v * eqUnit(b.ra, b.dec)[i], 0))) * 180) / Math.PI;
/** Day in the range when f is largest. */
const peak = (from: number, days: number, f: (ms: number) => number) => { let best = from; for (let k = 0; k <= days * 4; k++) { const t = from + k * 21600000; if (f(t) > f(best)) best = t; } return best; };

describe("planets", () => {
  it("Venus and Mercury cross the Sun's disk on the days they did", () => {
    const venus = Date.UTC(2012, 5, 6, 1, 30), mercury = Date.UTC(2019, 10, 11, 15, 20);
    expect(apart(at(venus, "Venus"), sunPosition(venus))).toBeLessThan(0.27);     // the Sun's radius
    expect(apart(at(mercury, "Mercury"), sunPosition(mercury))).toBeLessThan(0.27);
  });
  it("Jupiter and Saturn meet on December 21, 2020", () => {
    const t = Date.UTC(2020, 11, 21, 18);
    expect(apart(at(t, "Jupiter"), at(t, "Saturn"))).toBeLessThan(0.3);           // 0.1° in the sky; the formulas allow 0.2°
  });
  it("Mars is opposite the Sun in October 2020 and bright, as it was", () => {
    const t = peak(Date.UTC(2020, 8, 1), 90, (ms) => at(ms, "Mars").elongation);
    expect(Math.abs(t - Date.UTC(2020, 9, 13, 23)) / 86400000).toBeLessThan(1.5);
    expect(at(t, "Mars").mag).toBeCloseTo(-2.6, 0);
  });
});

describe("stars", () => {
  const b = readFileSync(fileURLToPath(new URL("../skydata/stars.bin", import.meta.url)));
  const stars = decodeStars(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), named = new Map(stars.filter((s) => s.name).map((s) => [s.name!, s]));
  it("holds the whole naked-eye sky, brightest first, with every named star found", () => {
    expect(stars.filter((s) => s.mag <= 6.5).length).toBeGreaterThan(8300);
    expect(stars[0].name).toBe("Sirius");
    expect(named.size).toBe(35);
    expect(named.get("Vega")!.mag).toBeCloseTo(0.03, 1);
  });
  it("draws Betelgeuse orange, Rigel blue-white and faint stars white", () => {
    const [r1, , b1] = starTint(named.get("Betelgeuse")!.bv, 0.5), [r2, , b2] = starTint(named.get("Rigel")!.bv, 0.13);
    expect(r1).toBeGreaterThan(b1 + 0.2);
    expect(b2).toBeGreaterThan(r2 + 0.1);
    expect(starTint(1.8, 5)).toEqual([1, 1, 1]);
  });
  it("precession carries Polaris toward the pole", () => {
    const P = precession(Date.UTC(2027, 0, 4)), d = named.get("Polaris")!.dir, z = P[6] * d[0] + P[7] * d[1] + P[8] * d[2];
    expect((Math.asin(z) * 180) / Math.PI).toBeCloseTo(89.38, 1);                 // 89.26 in 2000, nearest (89.54) about 2100
  });
});
