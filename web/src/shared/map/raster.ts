// Gridded map layers as images (Dark Sky's sky, change, satellite and siting layers). The pixels go to the map as they
// are: writing and re-reading a PNG for each slider step took longer than the model itself.
import type { ImageSource, Map as MlMap } from "maplibre-gl";

export type Rgba = [number, number, number, number];
interface Cells { nx: number; ny: number }

/** One pixel per cell. */
export function gridImage(g: Cells, px: (i: number) => Rgba) {
  const img = new ImageData(g.nx, g.ny), a = img.data;
  for (let i = 0, o = 0; i < g.nx * g.ny; i++, o += 4) { const c = px(i); a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; a[o + 3] = c[3]; }
  return img;
}

/** Twice the cells each way, through a smooth curve (Catmull-Rom) rather than straight lines. Cell centers of the finer
 *  grid fall 1/4 of a cell either side of the coarse ones, so two sets of weights cover it. A result is held between
 *  its two nearest cells' values, so the curve can't invent a place darker or brighter than the model's. */
export function smooth2(src: Float32Array, nx: number, ny: number) {
  const W = [[-0.0703125, 0.8671875, 0.2265625, -0.0234375], [-0.0234375, 0.2265625, 0.8671875, -0.0703125]];
  const line = (n: number) => Array.from({ length: 2 * n }, (_, k) => {
    const i = Math.floor((k - 1) / 2), c = (j: number) => Math.max(0, Math.min(n - 1, j));
    return { a: c(i - 1), b: c(i), c: c(i + 1), d: c(i + 2), w: W[k % 2 ? 0 : 1] };
  });
  const wide = new Float32Array(2 * nx * ny), out = new Float32Array(4 * nx * ny), X = line(nx), Y = line(ny);
  const between = (v: number, p: number, q: number) => (p < q ? Math.min(q, Math.max(p, v)) : Math.min(p, Math.max(q, v)));
  for (let y = 0, o = 0; y < ny; y++) for (const k of X) {
    const r = y * nx, b = src[r + k.b], c = src[r + k.c];
    wide[o++] = between(src[r + k.a] * k.w[0] + b * k.w[1] + c * k.w[2] + src[r + k.d] * k.w[3], b, c);
  }
  for (let y = 0, o = 0, w = 2 * nx; y < 2 * ny; y++) {
    const k = Y[y], ra = k.a * w, rb = k.b * w, rc = k.c * w, rd = k.d * w;
    for (let x = 0; x < w; x++) { const b = wide[rb + x], c = wide[rc + x]; out[o++] = between(wide[ra + x] * k.w[0] + b * k.w[1] + c * k.w[2] + wide[rd + x] * k.w[3], b, c); }
  }
  return out;
}

/** Colors for a value between lo and hi, looked up instead of worked out per pixel. */
export function ramp(lo: number, hi: number, color: (v: number) => [number, number, number] | Rgba, steps = 2048) {
  const lut = new Uint8ClampedArray(steps * 4);
  for (let k = 0; k < steps; k++) { const c = color(lo + ((hi - lo) * k) / (steps - 1)); lut.set([c[0], c[1], c[2], c[3] ?? 255], k * 4); }
  return { lo, hi, steps, lut };
}

/** A smoothed image of a gridded value. */
export function smoothImage(src: Float32Array, g: Cells, r: ReturnType<typeof ramp>) {
  const v = smooth2(src, g.nx, g.ny), img = new ImageData(2 * g.nx, 2 * g.ny);
  const out = new Uint32Array(img.data.buffer), lut = new Uint32Array(r.lut.buffer), k = (r.steps - 1) / (r.hi - r.lo);
  for (let i = 0; i < v.length; i++) out[i] = lut[Math.max(0, Math.min(r.steps - 1, Math.round((v[i] - r.lo) * k)))];
  return img;
}

export const setImage = (map: MlMap, id: string, image: ImageData, coordinates: Parameters<ImageSource["setCoordinates"]>[0]) =>
  (map.getSource(id) as ImageSource).updateImage({ image, coordinates });
