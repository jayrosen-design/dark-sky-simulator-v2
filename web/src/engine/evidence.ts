// How well the modeled sky agrees with observations, in words. Every number comes from the data package, so a rebuild
// updates the accuracy page, the site cards and the PDF together. The fit error is an average over the reference
// sites and is never quoted as one site's margin of error: no site has one yet.
import type { EngineData, Site } from "./types";

const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
const years = (a: string, b: string) => (a.slice(0, 4) === b.slice(0, 4) ? a.slice(0, 4) : `${a.slice(0, 4)}–${b.slice(0, 4)}`);

/** "0.24 mag darker than" / "0.11 mag brighter than": residuals are model minus observed, and more magnitudes is darker. */
export const versus = (residual: number) =>
  Math.abs(residual) < 0.005 ? "the same as" : `${Math.abs(residual).toFixed(2)} mag ${residual > 0 ? "darker" : "brighter"} than`;

/** Brightness ratio for a magnitude difference. */
export const ratio = (mag: number) => 10 ** (0.4 * Math.abs(mag));

export function siteEvidence(e: EngineData, s: Site): string[] {
  const near = s.sqm_near;
  const spread = s.nearby_spread ?? 0;
  return [
    `Position: ${s.position ?? "source not recorded in this data package"}. ${spread >= 0.3 ? `The modeled sky changes by ${spread.toFixed(2)} mag across the neighboring 0.4 km map cells, so exactly where you stand matters here.` : ""}`.trim(),
    `Reference value: ${s.seed_mag.toFixed(2)} mag, a figure from the project's design document; no published reading was found behind it. It is one of the ${e.anchor.n_sites} used to set the model's single brightness scale, so agreement here is not an independent test. The model is ${versus(s.residual)} it.`,
    near
      ? `Public meter readings within ${near.km} km: ${near.n} from ${near.places} place${near.places === 1 ? "" : "s"} (${years(near.first, near.last)}), median ${near.median_obs.toFixed(2)} mag. The model is ${versus(near.median_residual)} them (median of ${signed(near.median_residual)}). ${near.n < 10 ? "Too few to give this site an error range." : "They were not taken at the site itself."}`
      : near === null ? "Public meter readings within 5 km: none found. Nothing independent checks the model here." : "Public meter readings nearby: unknown in this data package.",
    `Measured at this site for this project: ${e.data_status.calibration.sqm_stations ? "see the station record" : "nothing yet"}. There is no margin of error for this site.`,
  ];
}

/** The same in one line, for the PDF's list of sites. */
export const siteEvidenceLine = (s: Site) =>
  `${s.name}: model ${versus(s.residual)} its reference value; ` + (s.sqm_near
    ? `${versus(s.sqm_near.median_residual)} ${s.sqm_near.n} public meter reading${s.sqm_near.n === 1 ? "" : "s"} within ${s.sqm_near.km} km.`
    : s.sqm_near === null ? "no public meter readings nearby." : "nearby meter readings unknown.");

/** The model-wide checks, for the PDF brief; the accuracy page lays the same figures out in full. */
export function modelEvidence(e: EngineData): string[] {
  const g = e.sanity.globe_at_night, m = e.growth_model;
  return [
    `Fitted, not a test: one brightness scale set on ${e.anchor.n_sites} reference values, typical miss ${e.anchor.rmse_mag.toFixed(2)} mag/arcsec² (RMSE). This is not any one site's margin of error.`,
    g.n_sqm && g.median_residual_sqm !== null
      ? `Independent of the fit: ${g.n_sqm} public Globe at Night meter readings from ${g.sqm_places} places, ${g.sqm_first} to ${g.sqm_last}. The model is ${versus(g.median_residual_sqm)} them (median, model minus observed), so real skies there were ${g.median_residual_sqm > 0 ? "brighter" : "darker"} than modeled.`
      : "Independent of the fit: no public meter readings inside the map area.",
    m.median_ape_pct !== undefined && m.nochange_median_ape_pct !== undefined
      ? `Growth forecast, tested on 2024 light it never saw (with today's housing and road maps): typical error ${m.median_ape_pct.toFixed(1)}% against ${m.nochange_median_ape_pct.toFixed(1)}% for assuming no change; correlation with the actual growth rate ${m.rate_corr?.toFixed(2)}.`
      : "Growth forecast: no held-out test in this data package.",
    "A positive magnitude change means a darker sky. Magnitudes are visual-band (V); a sky-quality meter's band is wider, and VIIRS sees almost no blue light.",
  ];
}
