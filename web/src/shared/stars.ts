// The naked-eye stars and the Milky Way for the night-sky views, from public catalogs (made by tools/sky/build.mjs).
import starsUrl from "./skydata/stars.bin?url";
import milkyWayUrl from "./skydata/milkyway.png?url";
import { BRIGHT_STARS, eqUnit } from "./sky";

export { milkyWayUrl };
export interface Star { dir: [number, number, number]; mag: number; bv: number; name?: string }   // dir: J2000 unit vector

/** Decode stars.bin (6 bytes a star, brightest first) and name the bright ones. */
export function decodeStars(buf: ArrayBuffer): Star[] {
  const v = new DataView(buf), out: Star[] = [];
  for (let o = 0; o < buf.byteLength; o += 6) out.push({ dir: eqUnit((v.getUint16(o, true) / 65536) * 360, (v.getUint16(o + 2, true) / 65535) * 180 - 90), mag: v.getUint8(o + 4) / 25 - 2, bv: v.getUint8(o + 5) / 100 - 0.5 });
  for (const n of BRIGHT_STARS) {
    const d = eqUnit(n.ra, n.dec), near = (s: Star) => s.dir[0] * d[0] + s.dir[1] * d[1] + s.dir[2] * d[2] > 0.999995;   // within 0.18°
    const s = out.find((x) => !x.name && near(x));   // the brightest there, as in a double star
    if (s) s.name = n.name;
  }
  return out;
}

let stars: Promise<Star[]> | null = null;
export const loadStars = () => (stars ??= fetch(starsUrl).then((r) => { if (!r.ok) throw new Error(`stars: ${r.status}`); return r.arrayBuffer(); }).then(decodeStars)
  .catch((err) => { stars = null; throw err; }));       // so that the next sky view tries again

/** Screen color for a B-V color index: temperature after Ballesteros (2012), then a blackbody fit. The eye loses color in
 *  faint light, so stars fade to white by magnitude 4. */
export function starTint(bv: number, mag: number): [number, number, number] {
  const T = 46 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));   // hundreds of kelvin
  const c = (v: number) => Math.max(0, Math.min(255, v)) / 255;
  const r = T <= 66 ? 1 : c(329.7 * (T - 60) ** -0.1332), g = T <= 66 ? c(99.47 * Math.log(T) - 161.1) : c(288.1 * (T - 60) ** -0.0755);
  const b = T >= 66 ? 1 : T <= 19 ? 0 : c(138.5 * Math.log(T - 10) - 305);
  const k = Math.max(0, Math.min(1, (4 - mag) / 3)), top = Math.max(r, g, b);
  return [r, g, b].map((x) => 1 + (x / top - 1) * k) as [number, number, number];
}
