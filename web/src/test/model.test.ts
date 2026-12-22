// The map, the budget and the open tab share one run of the model for each scenario.
import { expect, it } from "vitest";
import { dataPackage } from "./fixtures";
import { computeModel, sharedModel } from "../state/model";
import { DEFAULT_PARAMS, type ScenarioParams } from "../engine/scenario";

it("a shared run is reused for the same scenario and replaced for another", () => {
  const d = dataPackage(), a: ScenarioParams = { ...DEFAULT_PARAMS, shielding: { pct_converted: 100, target_u: 0 } }, b: ScenarioParams = { ...a, view_window: "evening", growth_baseline: "trend" };
  const first = sharedModel(d, a, "V");
  expect(sharedModel(d, a, "V")).toBe(first);
  const evening = sharedModel(d, b, "V");
  expect(evening).not.toBe(first);
  // Going back gives what a fresh package gives: nothing saved from the evening run leaks into the late-night one.
  const again = sharedModel(d, a, "V"), fresh = computeModel(dataPackage(), a, "V");
  expect(again.fields!.scnMag15).toEqual(fresh.fields!.scnMag15);
  expect(again.fields!.baseMag15).toEqual(fresh.fields!.baseMag15);
  expect(evening.fields!.baseMag15).toEqual(computeModel(dataPackage(), b, "V").fields!.baseMag15);
});

it("the map agrees with the panels at the reference sites, late at night and in the evening", () => {
  const d = dataPackage(), g = d.e.grids.a15;
  for (const view_window of ["late", "evening"] as const) {
    const m = computeModel(d, { ...DEFAULT_PARAMS, view_window }, "V");
    for (const s of m.sites) {
      const q = d.e.sites.find((x) => x.id === s.id)!, cell = Math.floor((g.north - q.lat) / g.res_deg) * g.nx + Math.floor((q.lon - g.west) / g.res_deg);
      expect(Math.abs(m.fields!.baseMag15[cell] - s.baseMag), `${s.id} ${view_window}`).toBeLessThan(0.02);
    }
  }
});
