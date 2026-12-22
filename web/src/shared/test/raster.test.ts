import { describe, expect, it } from "vitest";
import { ramp, smooth2 } from "../map/raster";

const at = (nx: number, ny: number, f: (x: number, y: number) => number) => Float32Array.from({ length: nx * ny }, (_, i) => f((i % nx) + 0.5, Math.floor(i / nx) + 0.5));

describe("smoothed grid images", () => {
  it("reproduces a slope away from the edges", () => {
    const f = (x: number, y: number) => 20 + 0.1 * x - 0.05 * y, out = smooth2(at(8, 6, f), 8, 6);
    for (let y = 3; y < 9; y++) for (let x = 3; x < 13; x++) expect(out[y * 16 + x]).toBeCloseTo(f((x + 0.5) / 2, (y + 0.5) / 2), 4);
  });
  it("never shows a value outside the cells around it", () => {
    const src = at(9, 9, (x, y) => (x === 4.5 && y === 4.5 ? 18 : 21.5)), out = smooth2(src, 9, 9);   // one bright town
    expect(Math.min(...out)).toBeGreaterThanOrEqual(18);
    expect(Math.max(...out)).toBeLessThanOrEqual(21.5);
    expect(out[0]).toBe(21.5);
  });
  it("looks colors up between the ends of its range", () => {
    const r = ramp(0, 1, (v) => [255 * v, 0, 0]);
    expect([...r.lut.slice(0, 4)]).toEqual([0, 0, 0, 255]);
    expect([...r.lut.slice(-4)]).toEqual([255, 0, 0, 255]);
  });
});
