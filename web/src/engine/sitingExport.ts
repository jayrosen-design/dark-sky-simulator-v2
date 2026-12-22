// PRD B-05: the shortlist as GeoJSON (site outlines plus RHO and CAV) and as a one-page scorecard. Both carry their
// weights, data vintages and caveats with them, and hold no timestamp, so the same data and weights give the same file.
import type { jsPDF } from "jspdf";
import { A08_SENTENCE } from "./brief";
import { CRITERIA, type Candidate, type LandEstimate, type ScoreLine, type Weights } from "./mcda";
import { STEP, TOP, type Stability } from "./sensitivity";
import type { EngineData, GridMeta } from "./types";

export interface SitingRef { id: string; name: string; lon: number; lat: number; score: number; pct: number; mag2024: number; mag2034: number; scorecard: ScoreLine[] }
export interface SitingInput {
  e: EngineData; grid: GridMeta; weights: Weights; candidates: Candidate[]; refs: SitingRef[]; stability: Stability;
  land: (LandEstimate | null)[]; // per candidate
  exclusions: string;            // the siting rules, as the panel words them
}

const r = (v: number, d: number) => (Number.isFinite(v) ? Number(v.toFixed(d)) : null);

/** Outline of a group of grid cells: the outer ring counterclockwise, then any holes clockwise (RFC 7946). */
export function outline(g: GridMeta, cells: number[]): [number, number][][] {
  const inside = new Set(cells);
  const has = (x: number, y: number) => x >= 0 && x < g.nx && y >= 0 && y < g.ny && inside.has(y * g.nx + x);
  // Directed boundary edges between cell corners with the site on the left; the key is the start corner (row 0 is north).
  const next = new Map<string, [number, number][]>();
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const k = `${x0},${y0}`;
    next.set(k, [...(next.get(k) ?? []), [x1, y1]]);
  };
  for (const c of cells) {
    const x = c % g.nx, y = Math.floor(c / g.nx);
    if (!has(x, y + 1)) edge(x, y + 1, x + 1, y + 1);
    if (!has(x + 1, y)) edge(x + 1, y + 1, x + 1, y);
    if (!has(x, y - 1)) edge(x + 1, y, x, y);
    if (!has(x - 1, y)) edge(x, y, x, y + 1);
  }
  const rings: [number, number][][] = [];
  while (next.size) {
    const [sx, sy] = next.keys().next().value!.split(",").map(Number);
    let x = sx, y = sy, dx = 0, dy = 0;
    const ring: [number, number][] = [];
    do {
      ring.push([x, y]);
      const k = `${x},${y}`, outs = next.get(k)!;
      // Where two cells touch only at a corner, turn right: that keeps to one gap, so a hole there gets its own ring.
      const i = Math.max(0, outs.findIndex(([nx, ny]) => nx - x === -dy && ny - y === dx));
      const [nx, ny] = outs.splice(i, 1)[0];
      if (!outs.length) next.delete(k);
      dx = nx - x; dy = ny - y; x = nx; y = ny;
    } while (x !== sx || y !== sy);
    rings.push([...ring, ring[0]]);
  }
  const area = (q: [number, number][]) => q.slice(1).reduce((a, [x, y], i) => a + q[i][0] * y - x * q[i][1], 0);
  return rings.sort((a, b) => area(a) - area(b)) // rows run south, so the counterclockwise outer ring has the most negative area
    .map((q) => q.map(([x, y]) => [r(g.west + x * g.res_deg, 6)!, r(g.north - y * g.res_deg, 6)!]));
}

export function caveats(e: EngineData): string[] {
  return [
    A08_SENTENCE,
    "Sky values are uncalibrated model output in mag/arcsec² at the zenith; a larger number is a darker sky.",
    "Scores rank ~1 km cells on open data. They do not recommend acquiring, leasing or building on any land: that needs a site visit, sky measurements, a title search and the owner's consent.",
    `Ownership and prices come from the ${e.land?.assessment_year ?? "?"} Florida DOR tax roll and ${e.land?.sale_years.join("–") ?? "?"} recorded sales: estimates, not appraisals or offers. Private owner names are withheld.`,
    "Drive time uses assumed road speeds from UF's campus, not a routed trip. Road distance is to the nearest mapped primary or secondary road and does not show legal access.",
    "Some cells are private land under a conservation easement (Florida Natural Areas Inventory). They score as protected land, but an easement usually limits new buildings: read its terms first.",
    `Rank ranges come from moving one weight at a time by ±${STEP * 100}%. How often a site stays in the top five is a count over those tests, not a probability.`,
  ];
}

export function vintages(e: EngineData): Record<string, string> {
  return {
    data_package: `${e.version}, ${e.mode} mode, built ${e.built}`,
    sky: e.data_status.viirs.loaded ? "Modeled from NASA VIIRS VNP46A2 2024 annual median and fixture inventories" : "Modeled from Census 2020 housing and fixture inventories (VIIRS not loaded)",
    sky_2034: `Extrapolated with ${e.growth_model.method}; no better than "no change" on total brightness in the back-test`,
    clarity: "PRD seed climatology: lower within 30 km of the coast, the same everywhere inland; not measured",
    land: e.land ? `${e.land.source}, ${e.land.assessment_year} roll` : "FNAI conservation lands, else housing density",
    water_and_flood: "NLCD 2021; WRI Aqueduct Floods V2 (2080, RCP8.5); FEMA National Flood Hazard Layer as of the build date",
  };
}

const card = (lines: ScoreLine[]) => Object.fromEntries(lines.flatMap((l) => [
  [`${l.criterion}_raw`, r(l.raw, 3)], [`${l.criterion}_score`, r(l.norm, 4)], [`${l.criterion}_contribution`, r(l.contrib, 4)]]));

export function sitingGeoJSON({ e, grid, weights, candidates, refs, stability: st, land, exclusions }: SitingInput) {
  const total = CRITERIA.reduce((a, k) => a + weights[k], 0) || 1;
  return {
    type: "FeatureCollection" as const,
    metadata: {
      title: "Dark Sky Simulator: observatory siting shortlist (PRD B-05)",
      caveats: caveats(e), vintages: vintages(e), exclusions: exclusions.trim(),
      weights: Object.fromEntries(CRITERIA.map((k) => [k, r(weights[k] / total, 4)])),
      sensitivity: { step: STEP, scenarios: st.cases, not_tested: st.untested },
      units: { sky_mag: "mag/arcsec², zenith", area: "km²", access_raw: "km to a mapped road", travel_raw: "minutes", urban_raw: "km", sprawl_raw: "% per 10 years" },
    },
    features: [
      ...candidates.map((c, i) => {
        const s = st.sites[i], l = land[i];
        return {
          type: "Feature" as const,
          geometry: { type: "Polygon" as const, coordinates: outline(grid, c.cellList) },
          properties: {
            kind: "candidate", rank: c.rank, county: e.region_county_names[c.county] ?? c.county, best_lat: r(c.lat, 5), best_lon: r(c.lon, 5),
            cells: c.cells, area_km2: r(c.cells * grid.dx_km * grid.dy_km, 2), score_mean: r(c.score, 4),
            sky_mag_2024: r(c.mag2024, 2), sky_mag_2034: r(c.mag2034, 2),
            rank_best: s.lo, rank_worst: s.hi, top_five_tests: s.topN, found_again_tests: s.found, tests: st.cases,
            public_land_share: l && l.parcelAcres > 0 ? r(l.publicShare, 2) : null,
            private_easement_cells: c.easementCells, best_cell_on_private_easement: c.easementBest,
            public_owner_type: l?.publicCat ? e.land?.categories[String(l.publicCat)] ?? null : null,
            market_usd_per_acre: l?.marketUsdAcre ? r(l.marketUsdAcre, 0) : null, largest_parcel_acres: l?.largest ? r(l.largest.acres, 0) : null,
            ...card(c.scorecard),
          },
        };
      }),
      ...refs.map((f, i) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [f.lon, f.lat] },
        properties: {
          kind: "benchmark", id: f.id, name: f.name, score: r(f.score, 4), score_percentile: r(f.pct, 0), sky_mag_2024: r(f.mag2024, 2), sky_mag_2034: r(f.mag2034, 2),
          rank_among_shortlist: st.benchmarks[i].rank, rank_best: st.benchmarks[i].lo, rank_worst: st.benchmarks[i].hi, ...card(f.scorecard),
        },
      })),
    ],
  };
}

const span = (s: { lo: number; hi: number }) => (s.lo === s.hi ? `${s.lo}` : `${s.lo}–${s.hi}`);

/** One landscape page: every candidate and both benchmarks, with the caveats underneath. */
export async function sitingScorecard({ e, weights, candidates, refs, stability: st, land, exclusions }: SitingInput): Promise<jsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "landscape" });
  const M = 36, W = doc.internal.pageSize.getWidth() - 2 * M;
  let y = 40;
  const text = (s: string, size: number, bold = false, color = 40) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
    for (const l of doc.splitTextToSize(s, W) as string[]) { doc.text(l, M, y); y += size * 1.3; }
  };
  const X = [0, 42, 142, 210, 256, 330, 392, 446, 530, 618];
  const row = (cells: string[], bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(8).setTextColor(20);
    cells.forEach((c, i) => doc.text(c, M + X[i], y));
    y += 11.5;
  };
  const drive = (l: ScoreLine[]) => { const t = l.find((x) => x.criterion === "travel")?.raw; return t !== undefined && Number.isFinite(t) ? `${Math.round(t)} min` : "–"; };
  const total = CRITERIA.reduce((a, k) => a + weights[k], 0) || 1;

  text("Observatory siting shortlist: scorecard", 15, true, 20);
  text(A08_SENTENCE, 10, true, 90);
  text(`Weights: ${CRITERIA.filter((k) => weights[k] > 0).map((k) => `${(e.seed.mcda.weights[k]?.label ?? k).replace(/^[A-Z]/, (c) => c.toLowerCase())} ${Math.round((100 * weights[k]) / total)}%`).join(", ")}.`, 8);
  y += 6;
  row(["Rank", "Best cell", "County", "Score", "Sky 2024 > 2034", "Drive", "Public", "Parcel (ac)", `Rank, ±${STEP * 100}% weights`, `Top ${TOP} in`], true);
  candidates.forEach((c, i) => {
    const l = land[i], s = st.sites[i];
    row([`${c.rank}${c.easementBest ? " *" : ""}`, `${c.lat.toFixed(3)}, ${c.lon.toFixed(3)}`, e.region_county_names[c.county] ?? c.county, c.score.toFixed(3),
      `${c.mag2024.toFixed(2)} > ${c.mag2034.toFixed(2)}`, drive(c.scorecard), l && l.parcelAcres > 0 ? `${Math.round(l.publicShare * 100)}%` : "–",
      l?.largest ? Math.round(l.largest.acres).toLocaleString("en-US") : "–", span(s), `${s.topN} of ${st.cases} tests`]);
  });
  y += 3;
  refs.forEach((f, i) => row(["Existing", f.name, "", f.score.toFixed(3), `${f.mag2024.toFixed(2)} > ${f.mag2034.toFixed(2)}`, drive(f.scorecard), "–", "–",
    `would rank ${span(st.benchmarks[i])}`, ""], true));
  y += 5;
  if (candidates.some((c) => c.easementBest)) text("* The best cell is private land under a conservation easement.", 7.5, true);
  for (const c of caveats(e).slice(1)) text(c, 7.5);
  if (exclusions.trim()) text(exclusions.trim(), 7.5);
  text(Object.entries(vintages(e)).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(" · "), 7);
  return doc;
}
