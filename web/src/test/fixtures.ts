// Loads the real data package from web/public/dark-sky/data for tests (no network, no DOM).
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { decodeLin16, decodeLog16, unpackU16 } from "../data/load";
import type { EngineData, Lin16Meta, Log16Meta } from "../engine/types";
import type { DataPackage } from "../state/model";
import type { LandParcel, McdaData } from "../engine/mcda";
import type { SpotData } from "../engine/spots";

const DIR = fileURLToPath(new URL("../../public/dark-sky/data/", import.meta.url));
const u16 = (m: Log16Meta | Lin16Meta) => unpackU16(gunzipSync(readFileSync(DIR + m.file)), m.shape);

export const engine: EngineData = JSON.parse(readFileSync(DIR + "engine.json", "utf8"));

function log16(m: Log16Meta) {
  const all = decodeLog16(u16(m), m.lo, m.hi);
  const n = m.shape[0] * m.shape[1];
  return Array.from({ length: m.count }, (_, i) => all.subarray(i * n, (i + 1) * n));
}
function lin16(m: Lin16Meta) {
  const c = u16(m);
  const n = m.shape[0] * m.shape[1];
  return m.layers.map((l, i) => decodeLin16(c.subarray(i * n, (i + 1) * n), l.lo, l.hi));
}

export function dataPackage(): DataPackage {
  return {
    e: engine,
    base15: log16(engine.files.baseline_a15)[0],
    evening15: log16(engine.files.baseline_evening_a15)[0],
    basis: log16(engine.files.basis_a30),
    growth30: lin16(engine.files.growth_a30)[0],
    fixCat15: lin16(engine.files.fixtures_cat_a15),
    county15: (() => { const b = readFileSync(DIR + engine.files.county_a15.file); return new Int8Array(b.buffer, b.byteOffset, b.byteLength); })(),
  };
}

export const landParcels = (): LandParcel[] | null =>
  engine.land ? JSON.parse(readFileSync(DIR + engine.land.parcels_file, "utf8")) : null;

export function mcdaData(): McdaData {
  const layers = lin16(engine.files.mcda_b);
  const names = engine.files.mcda_b.names ?? [];
  const b = readFileSync(DIR + engine.files.mcda_b_county.file);
  return {
    grid: engine.grids.b,
    raw: Object.fromEntries(names.map((n, i) => [n, layers[i]])),
    county: new Int8Array(b.buffer, b.byteOffset, b.byteLength),
    countyFips: engine.files.mcda_b_county.values,
  };
}

/** The Stargaze layers: all land in the region, not only the cells fit for an observatory. */
export function spotData(): SpotData {
  const f = engine.files, layers = lin16(f.stargaze_b), b = readFileSync(DIR + f.stargaze_b_codes.file), n = b.byteLength / 2;
  return {
    grid: engine.grids.b, raw: Object.fromEntries(f.stargaze_b.names!.map((k, i) => [k, layers[i]])),
    county: new Int8Array(b.buffer, b.byteOffset, n), countyFips: f.stargaze_b_codes.values, ground: new Int8Array(b.buffer, b.byteOffset + n, n),
  };
}

/** The VIIRS stack (one layer per year) and trend layers [pct_change, step_year, step_pct], when built. */
export function viirsLayers() {
  if (!engine.files.viirs_a15 || !engine.files.viirs_trend_a15) return null;
  return { years: log16(engine.files.viirs_a15), trend: lin16(engine.files.viirs_trend_a15) };
}
