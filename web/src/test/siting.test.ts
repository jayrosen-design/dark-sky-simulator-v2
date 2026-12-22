// PRD B-04 (weight sensitivity) and B-05 (export), JAY-38.
import { describe, expect, it } from "vitest";
import { engine, landParcels, mcdaData } from "./fixtures";
import { CRITERIA, cellAt, defaultWeights, landEstimate, normalizeAll, percentile, rankSites, scorecard, wlc, type Weights } from "../engine/mcda";
import { STEP, stability, weightCases } from "../engine/sensitivity";
import { outline, sitingGeoJSON, sitingScorecard, type SitingInput } from "../engine/sitingExport";
import type { GridMeta } from "../engine/types";

const md = mcdaData();
const norm = normalizeAll(engine, md);
const w = defaultWeights(engine);
const score = wlc(norm, w);
const sites = rankSites(engine, md, norm, score, w);
const refs = engine.sites.filter((s) => s.reference).map((s) => {
  const i = cellAt(md.grid, s.lon, s.lat);
  return { id: s.id, name: s.name, lon: s.lon, lat: s.lat, cell: i, score: score[i], pct: percentile(score, score[i]), mag2024: md.raw.sky[i], mag2034: md.raw.mag_2034[i], scorecard: scorecard(md, norm, w, i) };
});
const st = stability(engine, md, norm, w, sites, refs);
const parcels = landParcels();
const input: SitingInput = { e: engine, grid: md.grid, weights: w, candidates: sites, refs, stability: st, exclusions: "",
  land: sites.map((s) => landEstimate(engine, md, s.cellList, s.best, 80, parcels)) };
const sum = (x: Weights) => CRITERIA.reduce((a, k) => a + x[k], 0);

describe("B-04 weight sensitivity", () => {
  it("test_B_04_moves_one_share_by_20_percent_and_rebalances_the_rest", () => {
    const { cases, untested } = weightCases(w);
    const total = sum(w);
    expect(untested).toEqual(CRITERIA.filter((k) => w[k] === 0));
    expect(cases.length).toBe(2 * (CRITERIA.length - untested.length));
    for (const c of cases) {
      expect(sum(c.weights)).toBeCloseTo(1, 12);
      expect(c.weights[c.criterion]).toBeCloseTo((w[c.criterion] / total) * (1 + c.dir * STEP), 12);
      // The others keep their proportions to each other.
      const others = CRITERIA.filter((k) => k !== c.criterion && w[k] > 0);
      for (const k of others) expect(c.weights[k] / c.weights[others[0]]).toBeCloseTo(w[k] / w[others[0]], 10);
      for (const k of untested) expect(c.weights[k]).toBe(0);
    }
  });
  it("a single 100% weight and all-zero weights have nothing to test", () => {
    const only = Object.fromEntries(CRITERIA.map((k) => [k, k === "sky" ? 0.4 : 0])) as Weights;
    expect(weightCases(only).cases).toEqual([]);
    expect(weightCases(only).untested).toEqual([...CRITERIA]);
    expect(weightCases(Object.fromEntries(CRITERIA.map((k) => [k, 0])) as Weights).cases).toEqual([]);
  });
  it("test_B_04_reports_rank_range_and_top_five_count_for_each_candidate", () => {
    expect(st.sites.length).toBe(sites.length);
    st.sites.forEach((s, i) => {
      expect(s.rank).toBe(sites[i].rank);
      expect(s.lo).toBeLessThanOrEqual(s.rank);
      expect(s.hi).toBeGreaterThanOrEqual(s.rank);
      expect(s.topN).toBeLessThanOrEqual(st.cases);
      if (s.lo > 5) expect(s.topN).toBe(0);
    });
    // Some rank has to move, or the test is not testing anything.
    expect(st.sites.some((s) => s.lo !== s.hi)).toBe(true);
  });
  it("ties share the better rank", () => {
    const twins = [sites[0], { ...sites[0], rank: 2 }, sites[5]];
    const t = stability(engine, md, norm, w, twins, []);
    expect(t.sites.map((s) => s.rank)).toEqual([1, 1, 3]);
    expect(t.sites[1]).toEqual(t.sites[0]);
  });
  it("cells ruled out for water, flooding or distance stay out under every weighting", () => {
    const out = score.reduce((n, v) => n + (Number.isNaN(v) ? 1 : 0), 0);
    expect(out).toBeGreaterThanOrEqual(engine.files.mcda_b.excluded!.cells);
    for (const c of weightCases(w).cases) {
      const s = wlc(norm, c.weights);
      for (let i = 0; i < s.length; i++) if (Number.isNaN(score[i]) !== Number.isNaN(s[i])) throw new Error(`cell ${i} changed`);
      for (const x of rankSites(engine, md, norm, s, c.weights)) for (const k of x.cellList) expect(Number.isFinite(score[k])).toBe(true);
    }
  });
  it("RHO and CAV stay as benchmarks", () => {
    expect(st.benchmarks.map((b) => b.id).sort()).toEqual(["CAV-BillyDodd", "RHO-Dome1"]);
    // A benchmark's rank counts the shortlisted sites that score higher, so 21 means below all twenty.
    for (const b of st.benchmarks) expect(b.hi).toBeLessThanOrEqual(sites.length + 1);
  });
});

describe("B-05 export", () => {
  const g: GridMeta = { ...md.grid, west: 0, north: 10, res_deg: 1, nx: 10, ny: 10 };
  const at = (x: number, y: number) => y * 10 + x;
  const area = (q: number[][]) => q.slice(1).reduce((a, [x, y], i) => a + (q[i][0] * y - x * q[i][1]) / 2, 0);

  it("outlines a block, a block with a hole and a corner pinch", () => {
    expect(outline(g, [at(0, 0)])).toHaveLength(1);
    expect(area(outline(g, [at(0, 0), at(1, 0), at(0, 1)])[0])).toBe(3);
    const ring = [0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => [x, y])).filter(([x, y]) => x !== 1 || y !== 1);
    const holed = outline(g, ring.map(([x, y]) => at(x, y)));
    expect(holed.map(area)).toEqual([9, -1]);
    // The hole opens to the outside only through a corner: the rings touch at a point but none visits a corner twice.
    const pinch = outline(g, ring.filter(([x, y]) => x !== 2 || y !== 2).map(([x, y]) => at(x, y)));
    expect(pinch.map(area)).toEqual([8, -1]);
    for (const q of pinch) expect(new Set(q.slice(1).map(String)).size).toBe(q.length - 1);
  });
  it("test_B_05_geojson_has_closed_outlines_scorecards_and_caveats", () => {
    const j = sitingGeoJSON(input);
    expect(j.features.length).toBe(sites.length + 2);
    j.features.slice(0, sites.length).forEach((f, i) => {
      const rings = f.geometry.coordinates as number[][][];
      expect(area(rings[0])).toBeGreaterThan(0);
      for (const q of rings) expect(q[0]).toEqual(q[q.length - 1]);
      expect(rings.reduce((a, q) => a + area(q), 0) / md.grid.res_deg ** 2).toBeCloseTo(sites[i].cells, 1);
      const p = f.properties;
      for (const k of CRITERIA) for (const s of ["raw", "score", "contribution"]) expect(p).toHaveProperty(`${k}_${s}`);
    });
    const text = JSON.stringify(j);
    expect(text).toContain("planning projections, not observed outcomes");
    expect(text).toContain("not a probability");
    expect(text).toContain("do not recommend acquiring");
    expect(j.metadata.vintages.data_package).toContain(engine.built);
    for (const p of parcels!.slice(0, 5000)) if (p.owner && p.owner.length > 8) expect(text).not.toContain(p.owner);
  });
  it("private land under an easement is flagged wherever the shortlist touches it (ADR 0016)", () => {
    const e = md.raw.easement;
    expect(e.some((v) => v > 0.5)).toBe(true);
    for (const s of sites) {
      expect(s.easementCells).toBe(s.cellList.filter((k) => e[k] > 0.5).length);
      expect(s.easementBest).toBe(e[s.best] > 0.5);
    }
    const p = sitingGeoJSON(input).features.slice(0, sites.length).map((f) => f.properties);
    expect(p.map((x) => "private_easement_cells" in x && x.private_easement_cells)).toEqual(sites.map((s) => s.easementCells));
    // A data package without the layer flags nothing rather than failing.
    const { easement: _drop, ...raw } = md.raw;
    expect(rankSites(engine, { ...md, raw }, norm, score, w).every((s) => s.easementCells === 0 && !s.easementBest)).toBe(true);
  });
  it("the same data and weights give the same file", () => {
    const again = stability(engine, md, norm, w, sites, refs);
    expect(JSON.stringify(sitingGeoJSON({ ...input, stability: again }))).toBe(JSON.stringify(sitingGeoJSON(input)));
  });
  it("the scorecard fits one page", async () => {
    const doc = await sitingScorecard(input);
    expect(doc.getNumberOfPages()).toBe(1);
  });
});
