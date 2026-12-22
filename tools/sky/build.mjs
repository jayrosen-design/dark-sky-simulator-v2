// Make the night sky's star list and Milky Way picture from public catalogs:
//   node tools/sky/build.mjs            (run in the project folder; writes web/src/shared/skydata/)
// Sources, saved by hand in data_raw/ (not in the repository):
//   data_raw/sky_bsc5/bsc5.dat.gz       Yale Bright Star Catalogue, 5th revised ed. (Hoffleit & Warren 1991)
//                                       http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz
//   data_raw/sky_nasa_4851/milkyway_2020_4k.exr   NASA Deep Star Maps 2020 (visualization 4851), from Gaia DR2
//                                       https://science.nasa.gov/svs/deep-star-maps-2020
import { readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync, gunzipSync } from "node:zlib";
import { EXRLoader } from "../../web/node_modules/three/examples/jsm/loaders/EXRLoader.js";
import { FloatType } from "../../web/node_modules/three/build/three.module.js";

const OUT = "web/src/shared/skydata/";

// ---- stars: 6 bytes each. RA and Dec as uint16 over 360° and 180°, then V as (V + 2) x 25 and B-V as (B-V + 0.5) x 100.
const FAINTEST = 6.7;   // the darkest natural sky the app shows has a naked-eye limit of 6.6
const rows = gunzipSync(readFileSync("data_raw/sky_bsc5/bsc5.dat.gz")).toString("latin1").split("\n").filter((l) => l.slice(75, 77).trim());
const stars = rows.map((l) => ({
  ra: 15 * (+l.slice(75, 77) + l.slice(77, 79) / 60 + l.slice(79, 83) / 3600),
  dec: (l[83] === "-" ? -1 : 1) * (+l.slice(84, 86) + l.slice(86, 88) / 60 + l.slice(88, 90) / 3600),
  v: parseFloat(l.slice(102, 107)), bv: parseFloat(l.slice(109, 114)) || 0,
})).filter((s) => s.v <= FAINTEST).sort((a, b) => a.v - b.v);
const bin = Buffer.alloc(stars.length * 6), byte = (x) => Math.max(0, Math.min(255, Math.round(x)));
stars.forEach((s, i) => {
  bin.writeUInt16LE(Math.round((s.ra / 360) * 65536) % 65536, i * 6);
  bin.writeUInt16LE(Math.round(((s.dec + 90) / 180) * 65535), i * 6 + 2);
  bin[i * 6 + 4] = byte((s.v + 2) * 25); bin[i * 6 + 5] = byte((s.bv + 0.5) * 100);
});
writeFileSync(OUT + "stars.bin", bin);

// ---- Milky Way: the light of the stars too faint to see one by one. North at the top, RA 0h in the middle, RA growing
// to the left, as published. The gray level is brightness to the power 0.6, so faint winter reaches keep their detail.
const f = readFileSync("data_raw/sky_nasa_4851/milkyway_2020_4k.exr"), loader = new EXRLoader();
loader.setDataType(FloatType);
const { width: W, height: H, data } = loader.parse(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength));   // rows run south to north
const B = 4, w = W / B, h = H / B, light = new Float32Array(w * h), raw = Buffer.alloc((w + 1) * h);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) light[Math.floor((H - 1 - y) / B) * w + Math.floor(x / B)] += data[(y * W + x) * 4 + 1] / B / B;   // green, close to V
const at = (x, y) => light[Math.max(0, Math.min(h - 1, y)) * w + ((x + w) % w)];
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  let s = 0;   // softened over about a degree: finer than the eye sees in light this faint, and it removes single stars
  for (const [d, k] of [[-1, 1], [0, 2], [1, 1]]) s += k * (at(x - 1, y + d) + 2 * at(x, y + d) + at(x + 1, y + d));
  raw[y * (w + 1) + 1 + x] = byte(255 * (s / 16) ** 0.6);
}
const chunk = (type, body) => { const t = Buffer.concat([Buffer.from(type), body]), o = Buffer.alloc(8); o.writeUInt32BE(body.length); o.writeUInt32BE(crc32(t), 4); return Buffer.concat([o.subarray(0, 4), t, o.subarray(4)]); };
const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8;   // 8-bit gray
writeFileSync(OUT + "milkyway.png", Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
console.log(`${stars.length} stars (${stars.filter((s) => s.v <= 6.5).length} to magnitude 6.5), ${w} x ${h} Milky Way`);
