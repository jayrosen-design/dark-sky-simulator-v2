import { createContext, useContext } from "react";
import type { EngineData, Mode } from "../engine/types";
import { account, affectedStates, baselineState, countyStates, evaluateComponents, siteMetrics, stockViirs, viewWindow, type ComponentResult, type ScenarioParams } from "../engine/scenario";
import { combine, sampleGrid, skyFields } from "../engine/field";
import { economics } from "../engine/econ";
import { bortleTable } from "../engine/bortle";
import { useStore } from "./store";

export interface DataPackage {
  e: EngineData;
  base15: Float32Array;            // today late at night
  evening15: Float32Array | null;  // today in the evening, with ballfields lit
  basis: Float32Array[] | null; // lazy
  growth30: Float32Array | null;
  fixCat15: Float32Array[] | null; // modeled fixtures per 15" cell: street, commercial, residential, sports
  county15: Int8Array | null;      // index into e.files.county_a15.values, -1 outside the model counties
}

export const DataContext = createContext<DataPackage | null>(null);
export const useData = () => {
  const d = useContext(DataContext);
  if (!d) throw new Error("data not loaded");
  return d;
};

/** Today's artificial light for a mode and viewing window. No scenario changes it, so it is worked out once. */
const baseFields = new WeakMap<Float32Array[], Map<string, Float32Array>>();
function baseField(e: EngineData, basis: Float32Array[], key: string, results: () => ComponentResult[]) {
  const m = baseFields.get(basis) ?? new Map<string, Float32Array>();
  baseFields.set(basis, m);
  let f = m.get(key);
  if (!f) m.set(key, f = combine(e, basis, results(), "baseFlux"));
  return f;
}

/** Everything the panels, map and brief show for one scenario. Pure, so tests can call it directly. */
export function computeModel(d: DataPackage, params: ScenarioParams, mode: Mode) {
  const { e } = d;
  const table = bortleTable(e);
  const growthOn = params.growth_baseline === "trend";
  const years = params.growth_years;
  const results = evaluateComponents(e, params, mode);
  const resultsV = mode === "V" ? results : evaluateComponents(e, params, "V");
  const growthAt = (lon: number, lat: number) =>
    growthOn && d.growth30 ? sampleGrid(e.grids.a30, d.growth30, lon, lat) ** (years / 10) : null;
  const sites = siteMetrics(e, resultsV, growthAt);

  let fields = null;
  if (d.basis && d.evening15) {
    const scn = combine(e, d.basis, results, "flux");
    const w = params.view_window;
    const bas = baseField(e, d.basis, `${mode} ${w}`, () => results);
    const vScn = mode === "V" ? scn : combine(e, d.basis, resultsV, "flux");
    const vBas = baseField(e, d.basis, `V ${w}`, () => resultsV);
    fields = skyFields(e, w === "late" ? d.base15 : d.evening15, scn, bas, growthOn ? d.growth30 : null, years, vScn, vBas);
  }

  const affected = affectedStates(resultsV);
  const econ = economics(e, affected);
  const affectedAcct = account(affected);
  const county = countyStates(resultsV);
  const allAcct = account(county);

  const vBase = county.reduce((a, s) => a + stockViirs(e, baselineState(e, s.stock, viewWindow(e, params))), 0);
  const vScnV = county.reduce((a, s) => a + stockViirs(e, s), 0);
  const visBase = resultsV.reduce((a, r) => a + (r.comp.kind === "external" ? 0 : r.baseFlux.direct + r.baseFlux.reflected), 0);
  const visScn = resultsV.reduce((a, r) => a + (r.comp.kind === "external" ? 0 : r.flux.direct + r.flux.reflected), 0);
  const viirs = { viirsPct: (vScnV / vBase - 1) * 100, visualPct: (visScn / visBase - 1) * 100 };

  return { e, params, mode, table, results, resultsV, sites, fields, econ, affectedAcct, allAcct, viirs, growthOn, years };
}

export type Model = ReturnType<typeof computeModel>;

// The map, the budget and the open tab all read the model for the same scenario: one run serves them all.
let latest: { d: DataPackage; params: ScenarioParams; mode: Mode; m: Model } | null = null;
export function sharedModel(d: DataPackage, params: ScenarioParams, mode: Mode): Model {
  if (latest?.d !== d || latest.params !== params || latest.mode !== mode) latest = { d, params, mode, m: computeModel(d, params, mode) };
  return latest.m;
}

export function useModel(): Model {
  return sharedModel(useData(), useStore((s) => s.params), useStore((s) => s.mode));
}
