// Client-side basis-layer combiner (PRD 0A.2): scenario luminance = alpha * sum_c sum_k S_ck * layer_ck.
import type { EngineData, GridMeta } from "./types";
import { TERMS, type ComponentResult } from "./scenario";

export function combine(e: EngineData, basis: Float32Array[], results: ComponentResult[], which: "flux" | "baseFlux") {
  const n = basis[0].length;
  const out = new Float32Array(n);
  const a = e.anchor.alpha;
  for (const r of results) {
    for (const t of TERMS) {
      const w = a * r[which][t];
      if (w === 0) continue;
      const layer = basis[r.comp.layers[t]];
      for (let i = 0; i < n; i++) out[i] += w * layer[i];
    }
  }
  return out;
}

export function applyGrowth(field: Float32Array, growth: Float32Array, years: number) {
  const out = new Float32Array(field.length);
  const k = years / 10;
  for (let i = 0; i < field.length; i++) out[i] = field[i] * growth[i] ** k;
  return out;
}

/** Bilinear sample of a cell-centered grid at a lon/lat. */
export function sampleGrid(g: GridMeta, data: ArrayLike<number>, lon: number, lat: number) {
  const fx = (lon - g.west) / g.res_deg - 0.5;
  const fy = (g.north - lat) / g.res_deg - 0.5;
  const x0 = Math.max(0, Math.min(g.nx - 2, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(g.ny - 2, Math.floor(fy)));
  const tx = Math.min(1, Math.max(0, fx - x0));
  const ty = Math.min(1, Math.max(0, fy - y0));
  const v = (x: number, y: number) => data[y * g.nx + x];
  return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
}

/** Upsample a 30" window field to the 15" grid (factor 2, bilinear on cell centers): sampleGrid at every 15" cell, with
 *  each column's and row's position worked out once. It runs on every slider step. */
export function upsample2(src: Float32Array, g30: GridMeta, g15: GridMeta) {
  const { nx, ny } = g15, out = new Float32Array(nx * ny);
  const axis = (n: number, m: number, at: (k: number) => number) => {
    const i0 = new Int32Array(n), t = new Float64Array(n);
    for (let k = 0; k < n; k++) { const f = at(k); i0[k] = Math.max(0, Math.min(m - 2, Math.floor(f))); t[k] = Math.min(1, Math.max(0, f - i0[k])); }
    return { i0, t };
  };
  const X = axis(nx, g30.nx, (x) => (g15.west + (x + 0.5) * g15.res_deg - g30.west) / g30.res_deg - 0.5);
  const Y = axis(ny, g30.ny, (y) => (g30.north - (g15.north - (y + 0.5) * g15.res_deg)) / g30.res_deg - 0.5);
  for (let y = 0, o = 0; y < ny; y++) {
    const a = Y.i0[y] * g30.nx, b = a + g30.nx, ty = Y.t[y];
    for (let x = 0; x < nx; x++, o++) {
      const i = X.i0[x], tx = X.t[x];
      out[o] = (src[a + i] * (1 - tx) + src[a + i + 1] * tx) * (1 - ty) + (src[b + i] * (1 - tx) + src[b + i + 1] * tx) * ty;
    }
  }
  return out;
}

const magnitude = (artificial: Float32Array | Float64Array, natural: number) => {
  const out = new Float32Array(artificial.length);
  for (let i = 0; i < out.length; i++) out[i] = 12.6 - 2.5 * Math.log10(artificial[i] + natural);
  return out;
};
/** Today's sky in mag/arcsec², late at night or in the evening. No scenario changes it, so it is worked out once per data package. */
const todayMags = new WeakMap<Float32Array, Float32Array>();
export function todayMag15(e: EngineData, base15: Float32Array) {
  let m = todayMags.get(base15);
  if (!m) todayMags.set(base15, m = magnitude(base15, e.physics.L_nat));
  return m;
}

export interface SkyFields {
  baseMag15: Float32Array;   // today's zenith magnitude, 15"
  scnMag15: Float32Array;    // scenario (optionally grown) magnitude, 15"
  deltaMag15: Float32Array;  // scenario - baseline (positive = darker)
  relChange15: Float32Array; // scenario/baseline artificial luminance - 1 (any mode)
}

/**
 * V mode: magnitudes use the 15" baseline of the viewing window plus the 30" scenario/baseline ratio.
 * Other modes (scotopic, bands): only the relative change is meaningful; magnitudes stay V.
 */
export function skyFields(e: EngineData, today: Float32Array, scn30: Float32Array, bas30: Float32Array, growth30: Float32Array | null,
  years: number, vScn30?: Float32Array, vBas30?: Float32Array): SkyFields {
  const g15 = e.grids.a15, g30 = e.grids.a30;
  const Ln = e.physics.L_nat;
  const n30 = scn30.length, vs = vScn30 ?? scn30, vb = vBas30 ?? bas30;
  const grown = growth30 ? Float64Array.from(growth30, (g) => g ** (years / 10)) : null;
  const ratio = (scn: Float32Array, bas: Float32Array) => {
    const r = new Float32Array(n30);
    for (let i = 0; i < n30; i++) r[i] = bas[i] > 0 ? (scn[i] * (grown ? grown[i] : 1)) / bas[i] : 1;
    return upsample2(r, g30, g15);
  };
  const v15 = ratio(vs, vb);
  const r15 = vs === scn30 && vb === bas30 ? v15 : ratio(scn30, bas30);
  const n = today.length, baseMag = todayMag15(e, today);
  const scnMag = new Float32Array(n), dMag = new Float32Array(n), rel = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    scnMag[i] = 12.6 - 2.5 * Math.log10(today[i] * v15[i] + Ln);
    dMag[i] = scnMag[i] - baseMag[i];
    rel[i] = r15[i] - 1;
  }
  return { baseMag15: baseMag, scnMag15: scnMag, deltaMag15: dMag, relChange15: rel };
}
