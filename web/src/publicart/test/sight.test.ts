import { describe, expect, it } from "vitest";
import { type Block, clearBearing } from "../map/sight";

const LAT = 29.65, LON = -82.34, kx = 111320 * Math.cos((LAT * Math.PI) / 180), ky = 111320;
/** A box building: its middle in metres east and north of the work, half width, half depth, height. */
const box = (x: number, y: number, w: number, d: number, height: number): Block => ({ height,
  ring: [[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]].map(([a, b]) => [LON + (x + a) / kx, LAT + (y + b) / ky]) });
const work = { lon: LON, lat: LAT, height: 5 };
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("the 3D camera", () => {
  it("stays where it is when nothing is in the way", () => {
    expect(clearBearing(work, [], 62, 0)).toBe(0);
    expect(clearBearing(work, [box(0, 60, 20, 10, 12)], 62, 0)).toBe(0);      // behind the work, seen from the south
  });
  it("turns away from a building between it and the work", () => {
    const south = box(0, -20, 25, 10, 15), b = clearBearing(work, [south], 62, 0);   // looking north, this one hides the work
    expect(apart(b, 0)).toBeGreaterThan(50);
  });
  it("looks over a low or distant building", () => {
    expect(clearBearing(work, [box(0, -60, 25, 10, 8)], 62, 0)).toBe(0);      // the sight line has climbed about 27 m by then
  });
  it("finds the one open side of a courtyard", () => {
    const walls = [box(0, 25, 40, 8, 20), box(-25, 0, 8, 40, 20), box(0, -25, 40, 8, 20)];   // open to the east
    expect(apart(clearBearing(work, walls, 62, 0), 270)).toBeLessThanOrEqual(30);            // so the camera stands east, looking west
  });
  it("never shows the back of a mural", () => {
    for (const front of [0, 90, 180, 270]) expect(apart(clearBearing({ ...work, front }, [], 62, 0), front + 180)).toBeLessThanOrEqual(60);
  });
});
