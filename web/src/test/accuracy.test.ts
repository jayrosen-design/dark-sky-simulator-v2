// JAY-30: what the app says about its own accuracy comes from the data package, and never dresses the fit up as a site's margin.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { dataPackage, engine } from "./fixtures";
import AccuracyPanel from "../components/AccuracyPanel";
import { buildBrief } from "../engine/brief";
import { modelEvidence, siteEvidence, siteEvidenceLine, versus } from "../engine/evidence";
import { DEFAULT_PARAMS } from "../engine/scenario";
import type { EngineData } from "../engine/types";
import { computeModel, DataContext } from "../state/model";

const d = dataPackage();
const page = (e: EngineData) => renderToString(createElement(DataContext.Provider, { value: { ...d, e } }, createElement(AccuracyPanel)))
  .replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const g = engine.sanity.globe_at_night;

describe("accuracy page (JAY-30)", () => {
  it("keeps the fit and the independent check apart, with sample sizes, dates and the sign explained", () => {
    const t = page(engine);
    expect(t).toContain("Not calibrated");
    expect(t).toContain(`${engine.anchor.rmse_mag.toFixed(2)} mag`);
    expect(t).toContain("not the margin of error for any one site");
    expect(t).toContain(`${g.n_sqm} readings`);
    expect(t).toContain(`only ${g.sqm_places} places`);
    expect(t).toContain(g.sqm_first!);
    expect(t).toContain("a larger number is a darker sky");
    expect(t).toContain("barely better than");
  });
  it("every figure follows the data package, so a rebuild leaves nothing stale", () => {
    const e = structuredClone(engine);
    e.anchor.rmse_mag = 0.771; e.anchor.n_sites = 14;
    Object.assign(e.sanity.globe_at_night, { n_sqm: 977, median_residual_sqm: -0.883, mad_sqm: 0.664, sqm_places: 313, sqm_most_at_one_place: 29, median_residual_by_place: -0.991, sqm_first: "2031-01-02", sqm_last: "2032-03-04" });
    Object.assign(e.growth_model, { median_ape_pct: 88.8, nochange_median_ape_pct: 99.9, rate_corr: 0.123 });
    const text = page(e) + modelEvidence(e).join(" ");
    for (const s of ["0.77 mag", "977 ", "0.88 mag brighter", "0.66 mag", "313 places", "-0.99", "2031-01-02", "88.8%", "99.9%", "0.12"]) expect(text).toContain(s);
    const old = [engine.anchor.rmse_mag.toFixed(2) + " mag", `${g.n_sqm} readings`, `${g.sqm_places} places`, g.sqm_first!, `${engine.growth_model.median_ape_pct!.toFixed(1)}%`];
    for (const s of old) expect(text).not.toContain(s);
    // The model being brighter than the readings must not be reported as flattering the sky.
    expect(text).not.toContain("look better than they are");
    expect(text).toContain("so real skies there were darker than modeled");
  });
  it("missing data reads as unknown or none, never as a number", () => {
    const e = structuredClone(engine);
    Object.assign(e.sanity.globe_at_night, { n_sqm: 0, median_residual_sqm: null, mad_sqm: null, sqm_places: 0, median_residual_by_place: null, sqm_first: null, sqm_last: null });
    e.growth_model = { method: "trend" };
    e.sites = e.sites.map((s, i) => ({ ...s, sqm_near: i ? null : undefined }));
    const t = page(e) + modelEvidence(e).join(" ") + e.sites.flatMap((s) => siteEvidence(e, s)).join(" ");
    expect(t).toContain("nothing independent has checked the model");
    expect(t).toContain("skill is unknown");
    expect(t).toContain("unknown in this data package");
    expect(t).not.toMatch(/NaN|undefined|null/);
  });
  it("says darker and brighter the right way round", () => {
    expect(versus(0.52)).toBe("0.52 mag darker than");
    expect(versus(-0.11)).toBe("0.11 mag brighter than");
    expect(versus(0.001)).toBe("the same as");
  });
  it("a site never borrows the model-wide error as its own", () => {
    for (const s of engine.sites) {
      const t = siteEvidence(engine, s).join(" ") + siteEvidenceLine(s);
      expect(t).toContain("no margin of error for this site");
      if (Math.abs(s.residual).toFixed(2) !== engine.anchor.rmse_mag.toFixed(2)) expect(t).not.toContain(engine.anchor.rmse_mag.toFixed(2));
    }
  });
  it("the PDF carries the warning, the checks and every site's evidence", async () => {
    const doc = await buildBrief(computeModel(d, DEFAULT_PARAMS, "V"), (f) => `https://example.org/#f=${f}`);
    const text = [...doc.output().matchAll(/\(((?:[^()\\]|\\.)*)\)\s*Tj/g)].map((x) => x[1]).join(" ").replace(/\\([()])/g, "$1");
    expect(text).toContain("planning projections, not observed outcomes");
    expect(text).toContain("https://example.org/#t=accuracy");
    expect(text).toContain("no site has a margin of error yet");
    for (const s of engine.sites) expect(text).toContain(`${s.name}: model`);
  });
});
