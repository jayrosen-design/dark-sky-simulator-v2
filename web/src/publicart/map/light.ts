// Light on the 3D scene by Sun altitude: a small table read by interpolation, so dragging the time slider never jumps.
export interface Light {
  sun: number; sunColor: number[];        // direct sunlight on the works
  sky: number; skyColor: number[];        // light from the sky; never zero, so an unlit work still reads as a dark shape
  map: number[];                          // colour of the map's buildings
  lamps: number;                          // 0-1: how far the lamps on lit works are up
}

const rgb = (hex: number) => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

// [Sun altitude (degrees), sun, its colour, sky, its colour, buildings, lamps]
const TABLE: [number, number, number, number, number, number, number][] = [
  [-12, 0, 0xff9a5c, 1.1, 0x6f86c8, 0x1d2438, 1],       // night
  [-6, 0, 0xff9a5c, 1.15, 0x7f8fd0, 0x252c44, 1],         // end of civil twilight
  [-0.83, 0, 0xff9a5c, 1.2, 0xb3a6d0, 0x3a3a50, 0.7],      // sunset
  [3, 2.8, 0xffa765, 0.9, 0xc0bcdc, 0x4c4756, 0],
  [10, 3.4, 0xffd2a0, 0.9, 0xc4d3f0, 0x4d5265, 0],         // golden hour ends
  [30, 3.2, 0xfff3e0, 1.2, 0xc8dcff, 0x4a5a7a, 0],
  [90, 3.2, 0xfffaf0, 1.2, 0xc8dcff, 0x4a5a7a, 0],
];

export function lightAt(sunAlt: number): Light {
  const alt = Math.max(TABLE[0][0], Math.min(90, sunAlt));
  const k = Math.max(1, TABLE.findIndex((r) => r[0] >= alt)), a = TABLE[k - 1], b = TABLE[k], t = (alt - a[0]) / (b[0] - a[0]);
  const num = (i: number) => a[i] + (b[i] - a[i]) * t;
  const col = (i: number) => { const p = rgb(a[i]), q = rgb(b[i]); return p.map((x, j) => x + (q[j] - x) * t); };
  return { sun: num(1), sunColor: col(2), sky: num(3), skyColor: col(4), map: col(5), lamps: num(6) };
}
