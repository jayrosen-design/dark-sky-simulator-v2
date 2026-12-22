// JAY-33/187: the Levy and Alachua briefing sheets and the Levy walkthrough quote figures from this app. Each is recomputed
// here, so a data or model change can't leave a handout wrong.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dataPackage, engine } from "./fixtures";
import { comparePolicy, POLICIES, publicMoney } from "../engine/levy";
import { affectedStates, DEFAULT_PARAMS, type ScenarioParams } from "../engine/scenario";
import type { Group } from "../engine/types";
import { computeModel } from "../state/model";

const d = { ...dataPackage(), basis: null };
const doc = (n: string) => readFileSync(new URL(`../../../docs/${n}`, import.meta.url), "utf-8").replace(/\s+/g, " ");
const quotes = (n: string, figures: string[]) => { const t = doc(n); expect(figures.filter((f) => !t.includes(f)), n).toEqual([]); };
const two = (v: number) => `$${Number(v.toPrecision(2)).toLocaleString("en-US")}`;
const less = (s: { baseMag: number; scnMag: number }) => Math.round(100 * (1 - 10 ** (-0.4 * (s.scnMag - s.baseMag))));

describe("Levy sheet and walkthrough", () => {
  const c = comparePolicy(computeModel(d, POLICIES.find((p) => p.id === "replace")!.params, "V")), { low, base, high } = c.money;
  const site = (id: string) => c.sites.find((s) => s.id === id)!, words: Record<number, string> = { 9: "nine", 7: "seven", 3: "three" };
  it("quote the app's figures", () => {
    quotes("levy/levy-brief.html", [
      ...["CAV-BillyDodd", "RHO-Dome1", "BRN-Bronson", "CHF-Center"].map((id) => `<td>${site(id).baseMag.toFixed(2)}</td>`),
      `<td>${Math.round(c.lights.chiefland + c.lights.outside).toLocaleString("en-US")}</td>`, `<td>${two(base.capex)}</td><td>${two(high.capex)} to ${two(low.capex)}</td>`,
      `<td>${two(base.netUsd)}</td><td>${two(low.netUsd)} to ${two(high.netUsd)}</td>`, `<td>${less(site("BRN-Bronson"))}% · ${less(site("CHF-Center"))}%</td>`,
      `<td>${less(site("RHO-Dome1"))}% · ${less(site("CAV-BillyDodd"))}%</td>`]);
    quotes("levy/walkthrough.md", [`about ${two(base.capex)}`, `about ${two(base.netUsd)} a year`,
      `about ${words[less(site("BRN-Bronson"))]} percent less light, and Chiefland's about ${words[less(site("CHF-Center"))]}`, `only about ${words[less(site("RHO-Dome1"))]} percent`]);
    expect(low.netUsd).toBeLessThan(10000);
  });
});

describe("Alachua EPAC sheet", () => {
  const { shielding, cct_cap, intensity, curfew } = engine.seed.presets.groveland.params as unknown as ScenarioParams;
  const run = (groups: Group[]) => computeModel(d, { ...DEFAULT_PARAMS, shielding, cct_cap, intensity, curfew, selection: { groups, counties: ["12001"] } }, "V");
  const PUBLIC: Group[] = ["GRU", "Municipal", "Utility", "FDOT"], pub = run(PUBLIC), all = run([...PUBLIC, "Private"]);
  it("quotes the app's figures", () => {
    const states = affectedStates(pub.resultsV), money = (k: "low" | "base" | "high") => publicMoney(engine, states, k);
    const at = (m: typeof pub, id: string) => m.sites.find((s) => s.id === id)!, mil = (v: number, n = 0) => (v / 1e6).toFixed(n);
    const ids = ["PP-Overlook", "SF-Entrance", "NB-Rural", "GNV-Downtown"];
    quotes("alachua/epac-brief.html", [
      ...ids.map((id) => `<td>${at(all, id).baseMag.toFixed(2)}</td><td>${less(at(pub, id))}% less</td><td>${less(at(all, id))}% less</td>`),
      `about $${mil(money("base").capex)} million ($${mil(money("high").capex)} to $${mil(money("low").capex)} million) for ${Math.round(pub.affectedAcct.total).toLocaleString("en-US")} lights`,
      `about $${mil(money("base").netUsd, 1)} million a year ($${mil(money("low").netUsd, 1)} to $${mil(money("high").netUsd, 1)} million)`,
      `${money("base").paybackYears!.toFixed(0)} years to pay back, or ${money("high").paybackYears!.toFixed(0)} to ${money("low").paybackYears!.toFixed(0)}`]);
    const share = ids.map((id) => less(at(pub, id)) / less(at(all, id)));
    expect(Math.min(...share)).toBeGreaterThan(0.4);
    expect(Math.max(...share)).toBeLessThan(0.7);
  });
});

describe("Policy 5.3.7 comparison sheet", () => {
  const { shielding, cct_cap, intensity, curfew } = engine.seed.presets.groveland.params as unknown as ScenarioParams, ALL: Group[] = ["GRU", "Municipal", "Utility", "FDOT", "Private"];
  const row = (x: Partial<ScenarioParams>, groups = ALL) => {
    const m = computeModel(d, { ...DEFAULT_PARAMS, shielding, cct_cap, intensity, curfew, selection: { groups, counties: ["12001"] }, ...x }, "V");
    return ["PP-Overlook", "GNV-Downtown"].map((id) => less(m.sites.find((s) => s.id === id)!));
  };
  const cells = (r: number[][]) => [0, 1].map((k) => `<td>${r.map((x) => `${x[k]}%`).join(" · ")}</td>`).join("");
  it("quotes the app's figures", () => {
    quotes("policy-5.3.7/comparison.html", [
      `less light overhead than today</td>${cells([row({})])}`, `Public lights only</td>${cells([row({}, ALL.slice(0, 4))])}`, `Every light except GRU's street lights</td>${cells([row({}, ALL.slice(1))])}`,
      `About 1% instead of none</td>${cells([row({ shielding: { ...shielding, target_u: 2 } })])}`, `amber</td>${cells((["LED4000", "LED2700", "PCA590"] as const).map((c) => row({ cct_cap: c })))}`,
      `about $15 million</td>${cells([row({ curfew: { ...curfew, enabled: false } })])}`, `not 10 p.m.</td>${cells([row({ curfew: { ...curfew, start: "00:00" } })])}`]);
  });
});

describe("README headline table", () => {
  const g = engine.seed.presets.groveland.params as unknown as ScenarioParams, PUBLIC: Group[] = ["GRU", "Municipal", "Utility", "FDOT"], all = Object.keys(engine.county_names);
  const p = (x: Partial<ScenarioParams>): ScenarioParams => ({ ...DEFAULT_PARAMS, ...x }), both = ["12001", "12075"];
  const ordinance = (groups: Group[], counties: string[]) => p({ shielding: g.shielding, cct_cap: g.cct_cap, intensity: g.intensity, curfew: g.curfew, selection: { groups, counties } });
  const u0 = (counties: string[]) => p({ selection: { groups: PUBLIC, counties }, shielding: { pct_converted: 100, target_u: 0 }, cct_cap: "LED3000" });
  it.each<[string, ScenarioParams]>([
    ["Today (model, late night)", p({})], ["All public fixtures U0 + 3000K", u0(both)], ["Groveland-style, public only", ordinance(PUBLIC, both)],
    ["Groveland-style, public + private", ordinance([...PUBLIC, "Private"], both)], ["Groveland-style, public + private, all 8 counties", ordinance([...PUBLIC, "Private"], all)],
    ["Levy overlays (LZ0 2 mi, LZ1 5 mi) around RHO and CAV", p({ overlays: ["RHO", "CAV"].map((site) => ({ site, lz0_radius_mi: 2, lz1_radius_mi: 5 })) })],
    ["Marion public fixtures U0 + 3000K (alone)", u0(["12083"])], ["Today, evening (20:30–22:30)", p({ view_window: "evening" })],
  ])("%s", (row, params) => {
    const m = computeModel(d, params, "V"), at = (id: string) => m.sites.find((s) => s.id === id)!.scnMag.toFixed(2);
    quotes("../README.md", [`| ${row} | ${at("PP-Overlook")} | ${at("RHO-Dome1")} | ${at("CAV-BillyDodd")} |`]);
  });
});
