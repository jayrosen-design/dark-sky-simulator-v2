// PRD B-04: does the observatory shortlist survive different weights? One weight at a time moves by ±20% of its share
// and the others shrink or grow in proportion so the shares still sum to 1. A share of how many tests a site passes is
// a count over these scenarios, not a probability: nothing here says how likely any set of weights is.
import type { EngineData } from "./types";
import { CRITERIA, rankSites, wlc, type Candidate, type Criterion, type McdaData, type Weights } from "./mcda";

export const STEP = 0.2;
export const TOP = 5;
const TIE = 1e-6; // scores closer than Float32 rounding count as a tie

export interface WeightCase { criterion: Criterion; dir: 1 | -1; weights: Weights }

/** The scenarios, plus the criteria a proportional change cannot test: at 0% (20% of nothing) or at 100% (nothing to rebalance). */
export function weightCases(w: Weights, step = STEP): { cases: WeightCase[]; untested: Criterion[] } {
  const total = CRITERIA.reduce((a, k) => a + w[k], 0) || 1;
  const cases: WeightCase[] = [], untested: Criterion[] = [];
  for (const k of CRITERIA) {
    const share = w[k] / total;
    if (share <= 0 || share >= 1) { untested.push(k); continue; }
    for (const dir of [-1, 1] as const) {
      const moved = Math.min(1, share * (1 + dir * step));
      const rest = (1 - moved) / (1 - share);
      cases.push({ criterion: k, dir, weights: Object.fromEntries(CRITERIA.map((j) => [j, j === k ? moved : (w[j] / total) * rest])) as Weights });
    }
  }
  return { cases, untested };
}

export interface SiteStability {
  rank: number;                       // with the current weights
  lo: number;                         // best rank reached, current weights included
  hi: number;                         // worst rank reached
  topN: number;                       // scenarios that place it in the top five
  found: number;                      // scenarios whose own map-wide search lands on this site again
}
export interface BenchmarkStability { id: string; rank: number; lo: number; hi: number }
export interface Stability {
  cases: number;
  untested: Criterion[];
  sites: SiteStability[];             // in candidate order
  benchmarks: BenchmarkStability[];   // where RHO and CAV would stand against the shortlist
  worst: { criterion: Criterion; dir: 1 | -1; newInTop: number } | null; // the scenario that changes the top five most
}

/** Competition ranking: ties share the better rank. */
const rankAmong = (v: number, all: number[]) => 1 + all.filter((x) => x > v + TIE).length;

export function stability(e: EngineData, d: McdaData, norm: Record<Criterion, Float32Array>, w: Weights, candidates: Candidate[],
  refs: { id: string; cell: number }[]): Stability {
  const { cases, untested } = weightCases(w);
  const mean = (score: Float32Array, cells: number[]) => cells.reduce((a, c) => a + score[c], 0) / cells.length;
  // The shortlist is held fixed and re-scored, so a rank always means "of these sites". Excluded cells stay NaN under any weights.
  const ranksFor = (score: Float32Array) => {
    const s = candidates.map((c) => mean(score, c.cellList));
    return { sites: s.map((v) => rankAmong(v, s)), refs: refs.map((r) => rankAmong(score[r.cell], s)) };
  };
  const base = ranksFor(wlc(norm, w));
  const sites: SiteStability[] = base.sites.map((r) => ({ rank: r, lo: r, hi: r, topN: 0, found: 0 }));
  const benchmarks: BenchmarkStability[] = refs.map((r, i) => ({ id: r.id, rank: base.refs[i], lo: base.refs[i], hi: base.refs[i] }));
  let worst: Stability["worst"] = null;
  for (const c of cases) {
    const score = wlc(norm, c.weights);
    const r = ranksFor(score);
    const again = new Set(rankSites(e, d, norm, score, c.weights).flatMap((s) => s.cellList));
    let newInTop = 0;
    sites.forEach((s, i) => {
      s.lo = Math.min(s.lo, r.sites[i]);
      s.hi = Math.max(s.hi, r.sites[i]);
      if (r.sites[i] <= TOP) { s.topN++; if (s.rank > TOP) newInTop++; }
      if (candidates[i].cellList.some((k) => again.has(k))) s.found++;
    });
    benchmarks.forEach((b, i) => { b.lo = Math.min(b.lo, r.refs[i]); b.hi = Math.max(b.hi, r.refs[i]); });
    if (!worst || newInTop > worst.newInTop) worst = { criterion: c.criterion, dir: c.dir, newInTop };
  }
  return { cases: cases.length, untested, sites, benchmarks, worst };
}
