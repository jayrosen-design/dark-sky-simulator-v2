// JAY-29: actions Levy County could consider, compared on one page. The base case is the app's own cost model, unchanged, so
// it always equals the Costs tab, a shared link and the PDF brief for the same scenario. The low and high cases change only
// who owns the lights outside Chiefland and the unit costs, because those are the two things nobody has confirmed.
import type { Model } from "../state/model";
import { economics, type EconResult } from "./econ";
import { affectedStates, DEFAULT_PARAMS, type ScenarioParams, type StockState } from "./scenario";
import type { EngineData } from "./types";

export const LEVY = "12075";
export type PolicyId = "none" | "replace" | "protect";
export type CaseId = "low" | "base" | "high";

/** Share of street lights replaced after ten years if one in twenty is replaced each year (a 20-year life; assumption). */
export const REPLACED_PCT = 50;
const base = (patch: Partial<ScenarioParams>): ScenarioParams => ({ ...DEFAULT_PARAMS, selection: { groups: [], counties: [LEVY] }, ...patch });

export const POLICIES: { id: PolicyId; label: string; what: string; params: ScenarioParams }[] = [
  { id: "none", label: "No change", what: "Every light stays as it is.", params: base({}) },
  { id: "replace", label: "Shield as replaced", params: base({ selection: { groups: ["Municipal", "Utility"], counties: [LEVY] }, shielding: { pct_converted: REPLACED_PCT, target_u: 0 } }),
    what: `When a street light is due for replacement, the new one sends no light upward. Shown after ten years, with ${REPLACED_PCT}% of the unshielded street lights replaced (one in twenty a year; assumption).` },
  { id: "protect", label: "Protect two sites", params: base({ overlays: ["RHO", "CAV"].map((site) => ({ site, lz0_radius_mi: 2, lz1_radius_mi: 5 })) }),
    what: "Zones around Rosemary Hill Observatory and Chiefland Astronomy Village: amber, motion-only lights within 2 miles and shielded 2700 K lights out to 5 miles, public and private. The zones are hypothetical. Levy County has not adopted them." },
];

export const CASES: Record<CaseId, { label: string; what: string }> = {
  low: { label: "Low", what: "The utilities own the lights outside Chiefland and pass on no bill or maintenance saving. Unit costs are at the top of their range." },
  base: { label: "Middle", what: "The app's own assumptions: the lights outside Chiefland are split equally among Duke, Clay Electric and CFEC, and the savings reach whoever pays the bill." },
  high: { label: "High", what: "Every light outside Chiefland is billed for the energy it actually uses at $0.10 per kilowatt-hour, savings are passed on in full and unit costs are at the bottom of their range." },
};

function caseData(e: EngineData, c: CaseId, utility: boolean): EngineData {
  if (c === "base") return e;
  const P = e.seed.econ.params, cost = c === "low" ? "max" : "min", maint = c === "low" ? "min" : "max";
  const set = (k: string, v: number | undefined) => ({ [k]: { ...P[k], value: v ?? P[k].value } });
  return { ...e, seed: { ...e.seed,
    econ: { ...e.seed.econ, params: { ...P, ...set("capex_retrofit_u0", P.capex_retrofit_u0[cost]), ...set("avoided_maintenance", c === "low" && utility ? 0 : P.avoided_maintenance[maint]) } },
    catalog: e.seed.catalog && { ...e.seed.catalog, fixtures: e.seed.catalog.fixtures.map((f) => ({ ...f, unit_cost: { ...f.unit_cost, value: f.unit_cost[c === "low" ? "high" : "low"] ?? f.unit_cost.value } })) } } };
}

const OWNER: Partial<Record<CaseId, Record<string, number>>> = { low: { unknown: 1 }, high: { generic: 1 } };

export interface Money { capex: number; kwh: number; energyUsd: number; maintenanceUsd: number; netUsd: number; paybackYears: number | null }

/** Public money for one case, with the lights outside Chiefland costed apart from the rest because their owner is unknown. */
export function publicMoney(e: EngineData, affected: StockState[], c: CaseId): Money {
  const pub = affected.filter((s) => s.stock.public);
  const util = pub.filter((s) => s.stock.group === "Utility").map((s) => (OWNER[c] ? { ...s, stock: { ...s.stock, tariff: OWNER[c]! } } : s));
  const parts = [economics(caseData(e, c, true), util), economics(caseData(e, c, false), pub.filter((s) => s.stock.group !== "Utility"))];
  const sum = (f: (r: EconResult) => number) => parts.reduce((a, r) => a + f(r), 0);
  const capex = sum((r) => r.capex), netUsd = sum((r) => r.annualBenefit);
  return { capex, kwh: sum((r) => r.kwhSaved), energyUsd: sum((r) => r.usdEnergy), maintenanceUsd: sum((r) => r.opexDelta), netUsd, paybackYears: capex > 0 && netUsd > 0 ? capex / netUsd : null };
}

/** Lights replaced or dimmed, not merely selected. */
const changed = (states: StockState[]) => states.reduce((a, s) => a + s.stock.n * s.cohorts.filter((c) => c.replaced || c.dimmed).reduce((b, c) => b + c.frac, 0), 0);

/** What private owners would pay for the catalog's plainest shielded home and business fixtures. Never part of the public figures. */
function privateCost(e: EngineData, states: StockState[], end: "low" | "value" | "high") {
  const price = (id: string) => { const u = e.seed.catalog!.fixtures.find((f) => f.id === id)!.unit_cost; return u[end] ?? u.value; };
  return states.reduce((a, s) => a + s.stock.n * s.cohorts.filter((c) => c.replaced).reduce((b, c) => b + c.frac, 0) * price(s.stock.kind === "private_commercial" ? "wallpack_fc_3000" : "porch_fc_2700"), 0);
}

export function comparePolicy(m: Model) {
  const all = affectedStates(m.resultsV), priv = all.filter((s) => !s.stock.public);
  const lights = (g: string) => changed(all.filter((s) => s.stock.group === g));
  return {
    counties: [...new Set(all.map((s) => s.stock.county))],
    lights: { chiefland: lights("Municipal"), outside: lights("Utility"), sports: lights("Sports"), private: changed(priv) },
    money: { low: publicMoney(m.e, all, "low"), base: publicMoney(m.e, all, "base"), high: publicMoney(m.e, all, "high") },
    privateCost: { low: privateCost(m.e, priv, "low"), base: privateCost(m.e, priv, "value"), high: privateCost(m.e, priv, "high") },
    sites: m.sites.filter((s) => m.e.sites.find((x) => x.id === s.id)!.county === LEVY),
  };
}
export type Comparison = ReturnType<typeof comparePolicy>;

/** The option a scenario corresponds to; untouched settings count as "no change", anything else is the reader's own. */
export function policyOf(p: ScenarioParams): PolicyId | null {
  const key = (x: ScenarioParams) => JSON.stringify(x);
  return key(p) === key(DEFAULT_PARAMS) ? "none" : POLICIES.find((x) => key(x.params) === key(p))?.id ?? null;
}
