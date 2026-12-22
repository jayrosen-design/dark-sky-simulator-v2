// Loads the precomputed data package (web/public/dark-sky/data) and decodes the binary layers.
import type { EngineData, Lin16Meta, Log16Meta } from "../engine/types";

import { DATA_BASE as BASE, fetchJson } from "../shared/data";

export { fetchJson };

/** Undo pipeline/encode.py packing after gunzip: join the two bytes, put the sign back, then add up along rows and columns
 *  (mod 65536, which Uint16Array does by itself). */
export function unpackU16(raw: Uint8Array, [ny, nx]: [number, number]): Uint16Array {
  const n = raw.length / 2, u = new Uint16Array(n);
  for (let i = 0, y = 0; i < n; y = y + 1 === ny ? 0 : y + 1) {
    for (let x = 0, left = 0; x < nx; x++, i++) {
      const z = raw[i] | (raw[n + i] << 8);
      left += (z >>> 1) ^ -(z & 1);
      u[i] = y ? left + u[i - nx] : left;
    }
  }
  return u;
}

async function fetchU16(m: Log16Meta | Lin16Meta): Promise<Uint16Array> {
  const r = await fetch(BASE + m.file);
  if (!r.ok) throw new Error(`${m.file}: HTTP ${r.status}`);
  return unpackU16(new Uint8Array(await new Response(r.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), m.shape);
}

export function decodeLog16(codes: Uint16Array, lo: number, hi: number): Float32Array {
  // One power per possible code, then look-ups: the skyglow layers hold four million codes.
  const value = new Float32Array(65536), k = (hi - lo) / 65534;
  for (let c = 1; c < 65536; c++) value[c] = 10 ** (lo + (c - 1) * k);
  const out = new Float32Array(codes.length);
  for (let i = 0; i < codes.length; i++) out[i] = value[codes[i]];
  return out;
}

export function decodeLin16(codes: Uint16Array, lo: number, hi: number): Float32Array {
  const out = new Float32Array(codes.length);
  const k = (hi - lo) / 65534;
  for (let i = 0; i < codes.length; i++) out[i] = codes[i] === 65535 ? NaN : lo + codes[i] * k;
  return out;
}

export async function loadLog16(m: Log16Meta): Promise<Float32Array[]> {
  const codes = await fetchU16(m);
  const size = m.shape[0] * m.shape[1];
  const all = decodeLog16(codes, m.lo, m.hi);
  return Array.from({ length: m.count }, (_, i) => all.subarray(i * size, (i + 1) * size));
}

export async function loadLin16(m: Lin16Meta): Promise<Float32Array[]> {
  const codes = await fetchU16(m);
  const size = m.shape[0] * m.shape[1];
  return m.layers.map((l, i) => decodeLin16(codes.subarray(i * size, (i + 1) * size), l.lo, l.hi));
}

export async function loadInt8(file: string): Promise<Int8Array> {
  const r = await fetch(BASE + file);
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return new Int8Array(await r.arrayBuffer());
}

export const loadEngine = () => fetchJson<EngineData>("engine.json");
