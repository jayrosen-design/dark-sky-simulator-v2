// JAY-28/29/32: the Levy comparison keeps to Levy, its middle case is the app's own cost model, and unknowns never become savings.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { dataPackage, engine } from "./fixtures";
import LevyPanel from "../components/LevyPanel";
import UfPanel from "../components/UfPanel";
import { briefFigures } from "../engine/brief";
import { economics } from "../engine/econ";
import { comparePolicy, LEVY, POLICIES, policyOf, publicMoney } from "../engine/levy";
import { affectedStates, DEFAULT_PARAMS, type ScenarioParams } from "../engine/scenario";
import { computeModel, DataContext } from "../state/model";
import { decodeParams, encodeParams } from "../state/store";

const d = { ...dataPackage(), basis: null };
const model = (p: ScenarioParams) => computeModel(d, p, "V");
const of = (id: string) => { const m = model(POLICIES.find((p) => p.id === id)!.params); return { m, c: comparePolicy(m) }; };
const text = (el: Parameters<typeof createElement>[0]) => renderToString(createElement(DataContext.Provider, { value: d }, createElement(el))).replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("Levy lighting options", () => {
  it("no change changes nothing", () => {
    const { m, c } = of("none");
    expect(c.lights).toEqual({ chiefland: 0, outside: 0, sports: 0, private: 0 });
    for (const x of Object.values(c.money)) expect(x).toEqual({ capex: 0, kwh: 0, energyUsd: 0, maintenanceUsd: 0, netUsd: 0, paybackYears: null });
    for (const s of m.sites) expect(s.scnMag).toBe(s.baseMag);
  });
  it("light from outside Levy County stays fixed", () => {
    for (const { id } of POLICIES) {
      const { m, c } = of(id);
      expect(c.counties.filter((f) => f !== LEVY)).toEqual([]);
      for (const r of m.resultsV) if (r.comp.stocks.every((s) => s.county !== LEVY)) expect(r.flux).toEqual(r.baseFlux);
    }
  });
  it("the middle case equals the Costs tab, the shared link and the PDF", () => {
    for (const { id, params } of POLICIES) {
      const { m, c } = of(id), b = c.money.base;
      expect(b.capex).toBeCloseTo(m.econ.capex, 6);
      expect(b.netUsd).toBeCloseTo(m.econ.annualBenefit, 6);
      expect(b.kwh).toBeCloseTo(m.econ.kwhSaved, 6);
      const back = decodeParams(encodeParams(params))!;
      expect(policyOf(back)).toBe(id);
      expect(comparePolicy(model(back))).toEqual(c);
      const pdf = briefFigures(m).find((f) => f.field === "econ.capex")!.value;
      expect(pdf).toBe(b.capex >= 1e6 ? `$${(b.capex / 1e6).toFixed(2)}M` : `$${Math.round(b.capex).toLocaleString("en-US")}`);
    }
  });
  it("low, middle and high are in order, and only the money differs", () => {
    for (const id of ["replace", "protect"]) {
      const { low, base, high } = of(id).c.money;
      expect(low.capex).toBeGreaterThan(base.capex);
      expect(base.capex).toBeGreaterThan(high.capex);
      for (const k of ["energyUsd", "maintenanceUsd", "netUsd"] as const) { expect(low[k]).toBeLessThan(base[k]); expect(base[k]).toBeLessThanOrEqual(high[k] + 1e-9); }
      expect(low.kwh).toBeCloseTo(high.kwh, 6);
    }
  });
  it("private owners' costs never reach the public figures", () => {
    const { m, c } = of("protect");
    const pub = affectedStates(m.resultsV).filter((s) => s.stock.public);
    expect(c.lights.private).toBeGreaterThan(0);
    expect(c.privateCost.base).toBeGreaterThan(0);
    expect(publicMoney(engine, pub, "base")).toEqual(c.money.base);
  });
  it("dimming a flat-rate light saves energy but no money", () => {
    const m = model({ ...DEFAULT_PARAMS, selection: { groups: ["Utility"], counties: [LEVY] }, curfew: { ...DEFAULT_PARAMS.curfew, enabled: true } });
    const on = (tariff: Record<string, number>) => economics(engine, affectedStates(m.resultsV).map((s) => ({ ...s, stock: { ...s.stock, tariff } })));
    for (const t of ["Clay", "CFEC"]) { const r = on({ [t]: 1 }); expect(r.kwhSaved).toBeGreaterThan(0); expect(r.usdEnergy).toBe(0); expect(r.byTariff[0].flags).toContain("deemed tariff: dimming returns $0"); }
    // Duke bills unmetered lights dusk to dawn (docs/levy/README.md), so dimming alone lowers no bill in Levy County.
    const duke = on({ Duke: 1 });
    expect(duke.usdEnergy).toBe(0);
    expect(duke.byTariff[0].flags).toContain("unmetered lights are billed dusk to dawn: dimming returns $0");
    expect(on({ generic: 1 }).usdEnergy).toBeGreaterThan(0);
    // The nodes still cost money each year, so the net is negative and there is no payback to quote.
    const flat = on({ CFEC: 1 });
    expect(flat.annualBenefit).toBeLessThan(0);
    expect(flat.paybackYears).toBeNull();
    expect(publicMoney(engine, affectedStates(m.resultsV), "low").paybackYears).toBeNull();
  });
  it("a missing rate counts the energy, values it at $0 and says so", () => {
    const m = of("replace").m;
    const r = economics(engine, affectedStates(m.resultsV).map((s) => ({ ...s, stock: { ...s.stock, tariff: { unknown: 1 } } })));
    expect(r.kwhSaved).toBeCloseTo(m.econ.kwhSaved, 6);
    expect(r.usdEnergy).toBe(0);
    expect(r.byTariff).toHaveLength(1);
    expect(r.byTariff[0]).toMatchObject({ rateDate: "no rate on file", flags: ["no rate on file: bill saving counted as $0"] });
  });
});

describe("guided pages", () => {
  it("the Levy page says it is a draft, that zones are hypothetical and that the count is an estimate", () => {
    const t = text(LevyPanel);
    for (const s of ["isn't a budget", "no County office has reviewed it", "not a count", "Rosemary Hill Observatory", "Chiefland Astronomy Village"]) expect(t.replace(/&#x27;/g, "'")).toContain(s);
    expect(POLICIES.find((p) => p.id === "protect")!.what).toContain("hypothetical");
    expect(t).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the UF page shows both sites, today and in ten years, with what the numbers rest on", () => {
    const t = text(UfPanel).replace(/&#x27;/g, "'");
    for (const s of engine.sites.filter((x) => x.reference)) { expect(t).toContain(s.name); expect(t).toContain(s.seed_mag.toFixed(2)); expect(t).toContain(s.model_mag.toFixed(2)); }
    for (const s of ["not reviewed or endorsed by the University of Florida", "proves nothing", "barely better than assuming no change"]) expect(t).toContain(s);
    expect(t).not.toMatch(/NaN|undefined|loading/);
  });
});
