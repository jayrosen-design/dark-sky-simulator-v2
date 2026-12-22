// JAY-26: one Levy County scenario and the RHO/CAV comparison, frozen in docs/baseline/. A failure here means the same
// inputs now give a different answer. If that is intended, refresh the files: WRITE_BASELINE=1 npx vitest run src/test/baseline.test.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dataPackage, engine } from "./fixtures";
import { A08_SENTENCE, briefFigures, buildBrief, describeParams } from "../engine/brief";
import { DEFAULT_PARAMS, type ScenarioParams } from "../engine/scenario";
import { decodeState, encodeState } from "../shared/share";
import { computeModel } from "../state/model";

const DIR = fileURLToPath(new URL("../../../docs/baseline/", import.meta.url));
const APP = "https://dark-sky-simulator-v2.vercel.app/dark-sky/";
const pr = engine.seed.presets.groveland.params as Partial<ScenarioParams>;
// The Groveland-style ordinance, applied in Levy County only, with ten years of growth shown.
const params: ScenarioParams = { ...DEFAULT_PARAMS, selection: { groups: [...pr.selection!.groups], counties: ["12075"] }, shielding: pr.shielding!, cct_cap: pr.cct_cap!,
  intensity: pr.intensity!, curfew: pr.curfew!, amortization: pr.amortization!, growth_baseline: "trend", growth_years: 10 };
const link = (field: string) => `${APP}#s=${encodeState(params)}${field ? `&f=${field}` : ""}&b=${engine.built}`;
const m = computeModel(dataPackage(), params, "V");
const n = (v: number | null, d: number) => (v === null ? null : Number(v.toFixed(d)));
const now = {
  about: "Levy County with the Groveland-style ordinance on every fixture owner. Magnitudes are mag/arcsec² at the zenith (larger = darker); money is US dollars. " + A08_SENTENCE,
  data_package: { version: engine.version, mode: engine.mode, built: engine.built },
  link: link(""), params, describe: describeParams(params, engine),
  sites: m.sites.map((s) => ({ id: s.id, benchmark: Boolean(engine.sites.find((x) => x.id === s.id)!.reference), today: n(s.baseMag, 3), scenario: n(s.scnMag, 3),
    in_10_years_no_action: n(s.futureBaseMag, 3), in_10_years_scenario: n(s.futureScnMag, 3) })),
  public_cost: { capex_usd: Math.round(m.econ.capex), energy_saved_usd_per_year: Math.round(m.econ.usdEnergy), kwh_saved_per_year: Math.round(m.econ.kwhSaved), simple_payback_years: n(m.econ.paybackYears, 1) },
  fixtures: { affected: Math.round(m.affectedAcct.total), all: Math.round(m.allAcct.total), inventory_confidence: n(m.allAcct.confidence, 3) },
};

if (process.env.WRITE_BASELINE) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(DIR + "levy-scenario.json", JSON.stringify(now, null, 1) + "\n");
  writeFileSync(DIR + "levy-scenario-brief.pdf", Buffer.from((await buildBrief(m, link)).output("arraybuffer")));
}

describe("frozen baseline (JAY-26)", () => {
  const saved = JSON.parse(readFileSync(DIR + "levy-scenario.json", "utf8")) as typeof now;
  it("the Levy scenario gives the saved numbers", () => {
    // Everything but the build date, which changes with each rebuild even when no number does.
    const strip = (x: typeof now) => ({ ...x, data_package: { ...x.data_package, built: "" } });
    expect(strip(now)).toEqual(strip(saved));
  });
  it("reloading the saved link restores the same scenario", () => {
    const s = new URLSearchParams(saved.link.split("#")[1]).get("s")!;
    expect(decodeState<ScenarioParams>(s)).toEqual(params);
  });
  it("RHO and CAV are both compared, and the ordinance never makes a sky brighter", () => {
    const b = saved.sites.filter((s) => s.benchmark);
    expect(b.map((s) => s.id).sort()).toEqual(["CAV-BillyDodd", "RHO-Dome1"]);
    for (const s of saved.sites) {
      expect(s.scenario!).toBeGreaterThanOrEqual(s.today!);
      expect(s.in_10_years_scenario!).toBeGreaterThanOrEqual(s.in_10_years_no_action!);
    }
  });
  it("the saved PDF opens with the warning and shows the same figures", () => {
    const raw = readFileSync(DIR + "levy-scenario-brief.pdf", "latin1");
    const text = [...raw.matchAll(/\(((?:[^()\\]|\\.)*)\)\s*Tj/g)].map((x) => x[1].replace(/\\([()\\])/g, "$1"));
    expect(text[0]).toBe(A08_SENTENCE);
    for (const f of briefFigures(m)) expect(text).toContain(f.value.replace("²", "\xb2"));
  });
});
