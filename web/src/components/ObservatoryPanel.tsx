import { useEffect, useMemo, useState } from "react";
import { useData } from "../state/model";
import { useStore } from "../state/store";
import { useMcda, type RefRow } from "../state/mcda";
import { CRITERIA, defaultWeights, landEstimate, type Candidate, type LandEstimate, type ScoreLine } from "../engine/mcda";
import { stability, STEP, TOP, type Stability } from "../engine/sensitivity";
import { sitingGeoJSON, sitingScorecard, type SitingInput } from "../engine/sitingExport";
import type { EngineData } from "../engine/types";
import { Card, fmtInt, fmtPct, fmtUsd, Seg, Slider } from "./ui";

const UNIT: Record<string, (v: number) => string> = {
  sky: (v) => `${v.toFixed(2)} mag`, sprawl: (v) => `+${v.toFixed(0)}% / 10 yr`, clarity: (v) => `${(v * 100).toFixed(0)}% nights`,
  urban: (v) => `${v.toFixed(0)} km`, land: (v) => `class score ${v.toFixed(2)}`,
  elevation: (v) => `${v.toFixed(0)} m`, access: (v) => `${v.toFixed(1)} km`, travel: (v) => `${v.toFixed(0)} min drive`,
  land_cost: (v) => (Number.isFinite(v) ? `$${fmtInt(v)}/acre nearby sales` : "no sales data"),
};

function Scorecard({ lines }: { lines: ScoreLine[] }) {
  return (
    <table className="mt-1 w-full text-[11px]">
      <thead className="text-left text-star-500"><tr><th className="font-normal">Criterion</th><th className="font-normal">Raw</th><th className="text-right font-normal">Score</th><th className="text-right font-normal">Weight</th><th className="text-right font-normal">Contrib.</th></tr></thead>
      <tbody>
        {lines.map((l) => (
          <tr key={l.criterion} className="border-t border-ink-700">
            <td>{l.criterion}</td><td className="text-star-300">{UNIT[l.criterion]?.(l.raw) ?? l.raw}</td>
            <td className="text-right tabular-nums">{l.norm.toFixed(2)}</td><td className="text-right tabular-nums">{l.weight.toFixed(2)}</td>
            <td className="text-right tabular-nums">{l.contrib.toFixed(3)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The rules that removed cells from siting (docs/adr/0014), as one sentence; empty for older data packages. */
function exclusionText(e: EngineData) {
  const x = e.files.mcda_b.excluded, s = e.seed.mcda.exclusions;
  if (!x || !s) return "";
  const parts: string[] = [];
  if (x.applied) parts.push(`more than ${Math.round(s.wet_max_frac.value * 100)}% open water or wetland (NLCD 2021)`, `within ${s.coast_buffer_km.value} km of the Gulf`);
  if (s.min_elev_m) parts.push(`below ${s.min_elev_m.value} m elevation (storm-surge reach)`);
  if (x.flood && s.river_flood_max_m) parts.push(`in the 100-year coastal flood or more than ${s.river_flood_max_m.value} m of 100-year river flooding projected for 2080 under high emissions (WRI Aqueduct)`);
  const fc = x.fema_coverage;
  if (fc != null && s.floodplain_max_frac) parts.push(`more than ${Math.round(s.floodplain_max_frac.value * 100)}% inside FEMA's mapped 100-year floodplain${fc < 0.995 ? ` (FEMA data for ${Math.round(fc * 100)}% of the remaining cells)` : ""}`);
  if (s.max_drive_min) parts.push(`more than about ${s.max_drive_min.value} minutes' drive from ${e.seed.mcda.travel?.origin.label ?? "campus"}`);
  if (!parts.length) return "";
  return ` Cells ${parts.slice(0, -1).join(", ")}${parts.length > 1 ? " or " : ""}${parts[parts.length - 1]} are excluded (${x.cells.toLocaleString("en-US")} of ${x.of.toLocaleString("en-US")} cells).`;
}

/** Short cost label for a list row: public land is transferred or leased, private land is priced on nearby sales. */
function costLabel(l: LandEstimate) {
  if (l.publicShare >= 0.5) return `${Math.round(l.publicShare * 100)}% public land`;
  return l.marketCost !== null ? `≈${fmtUsd(l.marketCost)}` : "no price data";
}

function LandBlock({ e, l }: { e: EngineData; l: LandEstimate }) {
  const cats = e.land?.categories ?? {};
  const pubName = l.publicCat ? cats[String(l.publicCat)] : null;
  const p = l.largest;
  return (
    <div className="mt-2 rounded-md bg-ink-800/80 p-2 text-[11px]">
      <div className="mb-1 font-semibold text-star-100">Land & facilities ({l.targetAcres} acres)</div>
      <table className="w-full"><tbody>
        <tr><td className="pr-2 text-star-500">Market estimate</td><td className="tabular-nums">
          {l.marketCost !== null ? <>{fmtUsd(l.marketCost)} <span className="text-star-500">({fmtUsd(l.marketCostLow ?? 0)}–{fmtUsd(l.marketCostHigh ?? 0)})</span></> : "–"}
        </td></tr>
        <tr><td className="pr-2 text-star-500">Basis</td><td>
          {l.marketUsdAcre !== null ? `$${fmtInt(l.marketUsdAcre)}/acre, ${l.comps ? `median of ${l.comps} nearest qualified vacant-land sales` : "county median of qualified vacant-land sales (few nearby)"}, ${e.land?.sale_years.join("–")}` : "no qualified sales"}
        </td></tr>
        <tr><td className="pr-2 text-star-500">Tax-roll estimate</td><td className="tabular-nums">
          {l.assessedCost !== null ? `${fmtUsd(l.assessedCost)} ($${fmtInt(l.assessedUsdAcre ?? 0)}/acre just value, incl. any buildings × ${(l.saleToJustValue ?? 1).toFixed(2)} county sale/just-value ratio)` : "no private parcels ≥ 5 acres here"}
        </td></tr>
        <tr><td className="pr-2 text-star-500">Ownership</td><td>
          {l.parcelAcres > 0 ? `${fmtInt(l.parcelAcres)} acres in parcels ≥ 5 acres; ${Math.round(l.publicShare * 100)}% public${pubName ? ` (mostly ${pubName})` : ""}` : "no parcels ≥ 5 acres"}
          {l.publicShare > 0 && <span className="text-glow-400"> · public land: transfer, lease or MOU rather than purchase</span>}
        </td></tr>
        <tr><td className="pr-2 align-top text-star-500">Largest parcel</td><td>
          {p ? <>
            {fmtInt(p.acres)} acres, {cats[String(p.cat)]}{p.owner ? ` (${p.owner})` : ""} · parcel {p.parcel_id}
            <br />just value {fmtUsd(p.just_value)} (land {fmtUsd(p.land_value)}, existing buildings/facilities {fmtUsd(p.improvement_value)})
            {!l.largestFits && <span className="text-amber-400"> · smaller than {l.targetAcres} acres: assembly of parcels needed</span>}
          </> : "none ≥ 20 acres"}
        </td></tr>
      </tbody></table>
      <p className="mt-1 text-star-500">Florida DOR {e.land?.assessment_year} tax roll and recorded sales; estimates, not appraisals. Private owner names withheld.</p>
    </div>
  );
}

const range = (s: { lo: number; hi: number }) => (s.lo === s.hi ? `${s.lo}` : `${s.lo}–${s.hi}`);

/** B-04 in words, with the B-05 downloads beside it. */
function StabilityCard({ e, st, names, input }: { e: EngineData; st: Stability | null; names: Record<string, string>; input: () => SitingInput | null }) {
  const label = (k: string) => (e.seed.mcda.weights[k]?.label ?? k).toLowerCase();
  const save = async (kind: "geojson" | "pdf") => {
    const x = input();
    if (!x) return;
    if (kind === "pdf") { (await sitingScorecard(x)).save("observatory-shortlist-scorecard.pdf"); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(sitingGeoJSON(x), null, 1)], { type: "application/geo+json" }));
    a.download = "observatory-shortlist.geojson";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const btn = "rounded-md bg-ink-700 px-2 py-1 text-xs hover:bg-ink-600 disabled:opacity-50";
  return (
    <Card title="Does the shortlist hold up? (B-04)">
      {!st ? <p className="text-xs text-star-500">Testing other weights…</p> : !st.cases ? <p className="text-xs text-star-300">Give at least two criteria a weight to test the ranking.</p> : <>
        <p className="text-xs text-star-300">
          Each weight was moved up and down by {STEP * 100}% of its share, one at a time, with the others rebalanced: {st.cases} tests.{" "}
          <b className="text-star-100">{st.sites.filter((s) => s.topN === st.cases).length} of the current top {TOP}</b> stayed in the top {TOP} every time
          {st.sites.some((s) => s.rank > TOP && s.topN > 0) ? `, and ${st.sites.filter((s) => s.rank > TOP && s.topN > 0).length} lower-ranked site${st.sites.filter((s) => s.rank > TOP && s.topN > 0).length === 1 ? "" : "s"} moved into it at least once` : ""}.
        </p>
        <ul className="mt-1 text-xs text-star-300">
          {st.benchmarks.map((b) => <li key={b.id}>{names[b.id]}: {b.lo > st.sites.length ? `scores below all ${st.sites.length} shortlisted sites in every test` : `would rank ${range(b)} against the shortlist`}.</li>)}
        </ul>
        <p className="mt-1 text-[11px] text-star-500">
          Counts over these tests, not probabilities: nothing here says which weights are right. Sites whose scores differ in the third decimal are effectively tied.
          {st.untested.length ? ` Not tested: ${st.untested.map(label).join(", ")} (weight 0%).` : ""}
        </p>
      </>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button className={btn} disabled={!st} onClick={() => save("geojson")}>Site outlines (GeoJSON)</button>
        <button className={btn} disabled={!st} onClick={() => save("pdf")}>One-page scorecard (PDF)</button>
      </div>
      <p className="mt-1 text-[11px] text-star-500">Both files carry the weights, data dates and caveats. A high score is a reason to visit and measure a site, not to acquire it.</p>
    </Card>
  );
}

export default function ObservatoryPanel() {
  const { e } = useData();
  const mc = useMcda();
  const stored = useStore((s) => s.weights);
  const weights = useMemo(() => stored ?? defaultWeights(e), [stored, e]);
  const setWeights = useStore((s) => s.setWeights);
  const [open, setOpen] = useState<number | string | null>(null);
  const lp = e.seed.mcda.land_pricing;
  const acres = mc.acres ?? lp?.target_site_acres.value ?? 80;
  const setAcres = mc.setAcres;

  useEffect(() => { mc.load(e); }, [e]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mc.norm) mc.recompute(e, weights); }, [mc.norm, weights, e]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-run the weight tests once the sliders settle.
  const [st, setSt] = useState<Stability | null>(null);
  useEffect(() => {
    setSt(null);
    if (!mc.data || !mc.norm || !mc.score) return;
    const { data, norm } = mc;
    const t = setTimeout(() => setSt(stability(e, data, norm, weights, mc.candidates, mc.refs)), 250);
    return () => clearTimeout(t);
  }, [mc.candidates]); // eslint-disable-line react-hooks/exhaustive-deps

  const estimate = (cells: number[], best: number) =>
    mc.data && e.land ? landEstimate(e, mc.data, cells, best, acres, mc.parcels) : null;
  /** Reference sites are single points: use the 3 x 3 cells around them. */
  const around = (i: number) => {
    const g = mc.data!.grid, x = i % g.nx, y = Math.floor(i / g.nx), out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < g.nx && ny < g.ny) out.push(ny * g.nx + nx);
    }
    return out;
  };

  const exportInput = (): SitingInput | null => (!mc.data || !st ? null : {
    e, grid: mc.data.grid, weights, candidates: mc.candidates, stability: st, exclusions: exclusionText(e),
    land: mc.candidates.map((c) => estimate(c.cellList, c.best)),
    refs: mc.refs.map((r) => { const s = e.sites.find((x) => x.id === r.id)!; return { ...r, lon: s.lon, lat: s.lat }; }),
  });

  const labels = e.seed.mcda.weights;
  const row = (key: string | number, title: string, score: number, mag24: number, mag34: number, lines: ScoreLine[], land: LandEstimate | null, extra?: string, easement = 0) => (
    <li key={key} className="border-t border-ink-700 py-1">
      <button className="flex w-full items-center justify-between gap-2 text-left text-xs" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
        <span>{title}{extra && <span className="ml-1 text-star-500">{extra}</span>}</span>
        <span className="text-right tabular-nums text-star-300">{score.toFixed(3)} · {mag24.toFixed(2)} → {mag34.toFixed(2)}
          {land && <span className="block text-[10px] text-amber-400">{costLabel(land)}</span>}</span>
      </button>
      {open === key && <>
        <Scorecard lines={lines} />
        {land && <LandBlock e={e} l={land} />}
        {easement > 0 && <p className="mt-1 text-[11px] text-amber-400">{easement} of this site's cells are private land under a conservation easement. They score as protected land, but an easement usually limits new buildings: read its terms first.</p>}
      </>}
    </li>
  );

  return (
    <div className="space-y-3">
      <Card title="Weights (WLC)" right={<button className="text-[11px] text-amber-400" onClick={() => setWeights(defaultWeights(e))}>Research optical defaults</button>}>
        {CRITERIA.map((k) => (
          <Slider key={k} label={labels[k]?.label ?? k} value={Math.round(weights[k] * 100)} min={0} max={60} unit="%"
            onChange={(v) => setWeights({ ...weights, [k]: v / 100 })} />
        ))}
        <p className="text-[11px] text-star-500">Weights are renormalized to sum to 1. Ranking updates live (B-01). Land acquisition cost is not a PRD 6.6 criterion, so it starts at 0%; raise it to let price steer the ranking. Drive time from UF isn't one either: it starts at 15% so the ranking favors sites within reach of campus (ADR 0014); set it to 0% for the PRD weights.</p>
      </Card>

      {e.land && (
        <Card title="Site size for land estimates">
          <Seg label="Target site acres" value={acres} onChange={setAcres}
            options={(lp?.target_site_acres.options ?? [20, 40, 80, 160, 320]).map((a) => ({ value: a, label: `${a} ac` }))} />
          <p className="mt-1 text-[11px] text-star-500">
            Default 80 acres = Rosemary Hill Observatory (PRD 1.1). Prices come from {fmtInt(e.land.qualified_vacant_sales)} qualified vacant-land sales
            ({e.land.sale_years.join("–")}) and the {e.land.assessment_year} Florida DOR tax roll ({fmtInt(e.land.parcels)} parcels ≥ 5 acres in the 11 counties).
          </p>
        </Card>
      )}

      <Card title="Reference sites (B-06)">
        <ul>{mc.refs.map((r: RefRow) => row(r.id, r.name, r.score, r.mag2024, r.mag2034, r.scorecard, mc.data ? estimate(around(r.cell), r.cell) : null, `${r.pct.toFixed(0)}th pct`))}</ul>
      </Card>

      <StabilityCard e={e} st={st} names={Object.fromEntries(mc.refs.map((r) => [r.id, r.name]))} input={exportInput} />

      <Card title={`Top ${e.seed.mcda.top_sites.value} candidate sites (B-01, B-02)`} right={<span className="text-[11px] text-star-500">score · mag 2024 → 2034 · land</span>}>
        {mc.loading || !mc.score ? <p className="text-xs text-star-500">Loading criteria rasters…</p> : (
          <ol>{mc.candidates.map((c: Candidate, i) => row(c.rank, `#${c.rank} ${c.lat.toFixed(3)}, ${c.lon.toFixed(3)}`, c.score, c.mag2024, c.mag2034, c.scorecard,
            estimate(c.cellList, c.best), `${e.region_county_names[c.county] ?? c.county} · ${c.cells} cells${st?.cases && st.sites[i] ? ` · ranks ${range(st.sites[i])}, top ${TOP} in ${st.sites[i].topN}/${st.cases}` : ""}${c.easementBest ? " · best cell on a private easement" : ""}`, c.easementCells))}</ol>
        )}
        <p className="mt-2 text-[11px] text-star-500">
          Sites are ≥ {e.seed.mcda.site_min_cells.value} contiguous ~1 km cells among the best-scoring cells.
          {exclusionText(e)} 2034 values extrapolate
          {e.growth_model.method === "lightgbm"
            ? ` the LightGBM growth forecast, which assumes the 2018–2024 pace continues (back-test trained on 2012–2018, scored on 2024 over ${e.growth_model.n_cells?.toLocaleString("en-US")} lit cells: median error ${e.growth_model.median_ape_pct?.toFixed(1)}% vs ${e.growth_model.nochange_median_ape_pct?.toFixed(1)}% for no change and ${e.growth_model.naive_median_ape_pct?.toFixed(1)}% for each cell's own trend; lit radiance went from ${fmtPct(e.growth_model.lit_change_pct!["2012-2018"])} in 2012–2018 to ${fmtPct(e.growth_model.lit_change_pct!["2018-2024"])} in 2018–2024, a reversal no model trained on the earlier years could foresee)`
            : e.data_status.viirs.loaded ? " the per-cell VIIRS trend" : " the 2010→2020 housing-growth proxy (VIIRS not loaded; back-test unavailable)"}.
          Clarity uses the PRD seed climatology (0.50 coastal → 0.55 inland), not MODIS.
          {e.land ? " Land class uses Florida DOR parcel land-use codes (parcels ≥ 5 acres) plus FNAI conservation lands." : " Land class is a proxy (FNAI conservation lands, else housing density) until parcels load."}
        </p>
      </Card>
    </div>
  );
}
