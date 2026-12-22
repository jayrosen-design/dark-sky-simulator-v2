// The comparison table leaves out the map layers to be quick. Its sky and money must still be the ones the panels show.
import { expect, it } from "vitest";
import { comparedFigures } from "../components/ScenarioPanel";
import { DEFAULT_PARAMS, type ScenarioParams } from "../engine/scenario";
import { computeModel } from "../state/model";
import { decodeParams, encodeParams } from "../state/store";
import { dataPackage, engine } from "./fixtures";

it("a saved scenario gives the panels' figures", () => {
  const d = dataPackage(), g = engine.seed.presets.groveland.params as unknown as ScenarioParams, p = { ...DEFAULT_PARAMS, ...g, overlays: [], growth_baseline: "trend", growth_years: 10 } as ScenarioParams;
  const full = comparedFigures(computeModel(d, p, "scotopic")), saved = comparedFigures(computeModel({ ...d, basis: null }, decodeParams(encodeParams(p))!, "V"));
  expect(saved).toEqual(full);
  const today = comparedFigures(computeModel({ ...d, basis: null }, p, "V"), true);
  expect(today.slice(0, 4).map((f) => f.value)).toEqual(["20.72", "18.19", "21.63", "21.83"]);
  expect(today.every((f, i) => f.label === full[i].label)).toBe(true);
  expect(saved[4].value).toMatch(/^\$\d+\.\d\dM$/);
});

it("dimming alone costs nothing and still shows what it saves", () => {
  const d = { ...dataPackage(), basis: null }, money = (p: ScenarioParams) => comparedFigures(computeModel(d, p, "V")).slice(4).map((f) => f.value);
  expect(money(DEFAULT_PARAMS)).toEqual(["–", "–", "–"]);
  const [cost, saves, back] = money({ ...DEFAULT_PARAMS, intensity: { pct_reduction: 30 } });
  expect([cost, back]).toEqual(["$0", "none"]);
  expect(saves).toMatch(/^\$[1-9]/);
});
