// Which way to look at a work in 3D so that no building stands in front of it.
export interface Block { ring: number[][]; height: number }   // [lon, lat] outline and roof height, metres
export interface Target { lon: number; lat: number; height: number; front?: number }   // front: the compass direction a mural or wall faces

const REACH_M = 140;        // the camera's own distance on the ground at the zoom used for one work (18.8, tilted 62 degrees)
const STEP = 10;

/** The camera bearing, nearest to `prefer`, from which the work is best seen. `pitch` is the camera's tilt from straight down. */
export function clearBearing(t: Target, blocks: Block[], pitch: number, prefer: number): number {
  const kx = 111320 * Math.cos((t.lat * Math.PI) / 180), ky = 111320, rise = Math.tan(((90 - pitch) * Math.PI) / 180);   // how fast the line of sight climbs
  const near = blocks.map((b) => ({ h: b.height, p: b.ring.map(([lon, lat]) => [(lon - t.lon) * kx, (lat - t.lat) * ky]) }))
    .filter((b) => b.p.some(([x, y]) => Math.hypot(x, y) < REACH_M * 2));
  const looks = [0.25, 0.6, 0.95].map((f) => f * t.height);   // near the foot, the middle and the top
  /** Share of the work hidden when the camera looks along `bearing`, that is, stands on the opposite side. */
  const hidden = Array.from({ length: 360 / STEP }, (_, i) => {
    const a = ((i * STEP + 180) * Math.PI) / 180, ux = Math.sin(a), uy = Math.cos(a);
    let covered = 0;                                           // the height on the work below which something is in the way
    for (const { h, p } of near) {
      for (let j = 0; j + 1 < p.length; j++) {
        const [ax, ay] = p[j], ex = p[j + 1][0] - ax, ey = p[j + 1][1] - ay, det = ex * uy - ey * ux;
        if (Math.abs(det) < 1e-9) continue;
        const d = (ex * ay - ey * ax) / det, s = (ux * ay - uy * ax) / det;   // along the sight line; along the wall
        if (d > 0.2 && d < REACH_M && s >= 0 && s <= 1) covered = Math.max(covered, h - d * rise);
      }
    }
    return looks.filter((z) => z < covered).length / looks.length;
  });
  const n = hidden.length, apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  let best = { score: Infinity, bearing: prefer };
  for (let i = 0; i < n; i++) {
    const b = i * STEP, off = t.front === undefined ? 0 : apart(b, t.front + 180);
    const score = 4 * hidden[i] + hidden[(i + 1) % n] + hidden[(i + n - 1) % n] + (off > 60 ? 10 : off / 60) + apart(b, prefer) / 360;   // never the back of a mural
    if (score < best.score) best = { score, bearing: b };
  }
  return best.bearing;
}
