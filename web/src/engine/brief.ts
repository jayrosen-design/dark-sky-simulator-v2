// Module C legislative brief (PRD 3 Module C; v2.0 closes C-01 and A-08). Generated in the browser with jsPDF.
// A-08: the PDF opens with the planning-projection sentence and lists inventory confidence.
// C-01: every figure is a hyperlink to the app state and scenario field it came from.
import type { Model } from "../state/model";
import { formatSky } from "./bortle";
import { modelEvidence, siteEvidenceLine } from "./evidence";
import { pdfWriter } from "../shared/pdf";
import { siteToday } from "../shared/sky";
import type { ScenarioParams } from "./scenario";

export const A08_SENTENCE = "These outputs are planning projections, not observed outcomes.";

export interface BriefFigure { label: string; value: string; field: string }

const usd = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n).toLocaleString("en-US")}`);

const COLOR: Record<string, string> = { LED4000: "4000 K", LED3000: "3000 K", LED2700: "2700 K", PCA590: "2200 K or amber" };
const PLACE: Record<string, string> = { RHO: "Rosemary Hill Observatory", CAV: "Chiefland Astronomy Village" };

/** The settings in plain words. The last line, on deadlines, is a policy setting that changes no number. */
export function describeParams(p: ScenarioParams, e: Model["e"]) {
  const parts: string[] = [];
  parts.push(`Fixtures: ${p.selection.groups.join(", ") || "none"} in ${p.selection.counties.map((f) => e.county_names[f]).join(" + ") || "no county"}`);
  if (p.shielding.pct_converted) parts.push(`${p.shielding.pct_converted}% changed to lights ${p.shielding.target_u === 0 ? "that send none upward" : "with less uplight"} (U${p.shielding.target_u})`);
  if (p.cct_cap) parts.push(`color no cooler than ${COLOR[p.cct_cap] ?? p.cct_cap}`);
  if (p.intensity.pct_reduction) parts.push(`${p.intensity.pct_reduction}% less light from each`);
  if (p.curfew.enabled) parts.push(`${p.curfew.motion_only ? "on only when something moves" : `dimmed to ${p.curfew.dim_level_pct}%`} from ${p.curfew.start} to ${p.curfew.end}`);
  for (const o of p.overlays) parts.push(`stricter zones around ${PLACE[o.site] ?? o.site}: ${o.lz0_radius_mi} mi core (LZ0), ${o.lz1_radius_mi} mi buffer (LZ1)`);
  if (p.growth_baseline === "trend") parts.push(`after ${p.growth_years} more years of the recent growth in light`);
  for (const [slot, ch] of Object.entries(p.fixtures ?? {})) {
    const card = e.seed.catalog?.fixtures.find((f) => f.id === ch?.card);
    if (card && ch) parts.push(`${slot} fixtures: ${ch.pct}% replaced with ${card.name}`);
  }
  if (p.view_window === "evening") parts.push("sky values for the evening window");
  parts.push(`deadline for existing lights: private ${p.amortization.years} years, public ${p.amortization.public_deadline_years} years (a policy setting; the numbers show every change made)`);
  return parts;
}

/** Figures in the brief, each tied to the scenario field it came from (C-01). */
export function briefFigures(m: Model): BriefFigure[] {
  const r = m.econ;
  const figs: BriefFigure[] = [
    { label: "CAPEX (public fixtures)", value: usd(r.capex), field: "econ.capex" },
    { label: "Energy savings", value: `${usd(r.usdEnergy)}/yr (${Math.round(r.kwhSaved).toLocaleString("en-US")} kWh/yr)`, field: "econ.usd_saved" },
    { label: "O&M change", value: `${usd(r.opexDelta)}/yr`, field: "econ.opex_delta" },
    { label: "Simple payback", value: r.paybackYears ? `${r.paybackYears.toFixed(1)} years` : "no payback", field: "econ.payback" },
    ...(r.byCard.length ? [{ label: "Private owners' fixture cost", value: usd(r.privateCost), field: "econ.private_cost" }] : []),
  ];
  for (const s of m.sites) {
    const fin = m.growthOn && s.futureScnMag !== null ? s.futureScnMag : s.scnMag;
    figs.push({ label: s.name, value: `${formatSky(s.baseMag, m.table)} -> ${formatSky(fin, m.table)}`, field: `site_metrics.${s.id}` });
  }
  return figs;
}

export async function exportBrief(m: Model, link: (field: string) => string) {
  const doc = await buildBrief(m, link);
  doc.save(`dark-sky-brief-${siteToday()}.pdf`);
}

export async function buildBrief(m: Model, link: (field: string) => string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const { line, linked, gap } = pdfWriter(doc);

  // A-08 opening sentence, then inventory confidence.
  line(A08_SENTENCE, 12, "bold", [150, 60, 0]);
  line(`Inventory confidence: ${m.allAcct.confidence.toFixed(2)} across ${Math.round(m.allAcct.total).toLocaleString("en-US")} modeled fixtures ` +
    `(${Math.round(m.allAcct.public).toLocaleString("en-US")} public, ${Math.round(m.allAcct.private).toLocaleString("en-US")} private). ` +
    `Scenario acts on ${Math.round(m.affectedAcct.total).toLocaleString("en-US")} fixtures (confidence ${m.affectedAcct.confidence.toFixed(2)}).`, 9);
  line("Skyglow values are uncalibrated projections from modeled light sources and literature coefficients; no sky-quality meter data was used. Utility streetlight counts are modeled estimates. Bortle labels are bands on a computed magnitude.", 9, "normal", [90, 90, 90]);
  gap(6);
  line("Dark Sky Simulator v2.0 - Legislative briefing sheet", 16, "bold");
  line(`Alachua and Levy counties, Florida · generated ${siteToday()} · data package ${m.e.version} (${m.e.mode} mode, built ${m.e.built})`, 9, "normal", [90, 90, 90]);
  gap(6);

  line("Problem", 12, "bold");
  const t = m.e.trend_seed["12001"];
  line(t ? `Calibrated satellite radiance in Alachua County rose ${t.measured.county_black_marble_pct}% (NASA Black Marble) to ${t.measured.county_eog_pct}% (NOAA EOG) from 2013 to 2024, and ${t.measured.region_eog_pct}% across the surrounding 212 x 131 km region, the area behind the ${t.epac.region_pct}% cited in January 2026 [AC-EPAC]. ` : "");
  line(m.e.data_status.viirs.loaded ? "Per-pixel trends for both counties are in the data package." :
    "Levy County has no published radiance trend yet; the VIIRS 2012-2024 series for both counties is pending Earth Engine access.", 10);
  gap(4);

  line("Proposed ordinance parameters", 12, "bold");
  for (const s of describeParams(m.params, m.e)) line(`• ${s}`, 10);
  gap(4);

  line("Fiscal summary (public fixtures)", 12, "bold");
  for (const f of briefFigures(m).filter((x) => x.field.startsWith("econ."))) linked(f.label, f.value, link(f.field));
  for (const tl of m.econ.byTariff) line(`  ${tl.tariff}: ${usd(tl.usdSaved)}/yr - rate basis: ${tl.rateDate}${tl.flags.length ? ` (${tl.flags.join("; ")})` : ""}`, 8, "normal", [90, 90, 90]);
  line(`Unit costs: retrofit $${m.e.seed.econ.params.capex_retrofit_u0.value}/fixture, smart node $${m.e.seed.econ.params.capex_smart_node.value} (PRD 6.4 seed). Private compliance cost not estimated.`, 8, "normal", [90, 90, 90]);
  gap(4);

  line("Sky at named sites (zenith mag/arcsec², Bortle band)", 12, "bold");
  for (const f of briefFigures(m).filter((x) => x.field.startsWith("site_metrics."))) linked(f.label, f.value, link(f.field));
  gap(4);

  line("Legal points for counsel to check", 12, "bold");
  line("These come from the project's research notes. They are not legal advice or settled law.", 9);
  line("• Would nuisance abatement under F.S. 70.001(3)(e)(2) cover a lighting rule? [LEGAL-BH]", 9);
  line("• Would a deadline for existing lights hold? The notes cite Standard Oil v. Tallahassee, a ten-year deadline [LEGAL-BH]. Groveland's rules reach existing lights on August 15, 2032 (Ord. 2022-26) [GV-ORD].", 9);
  line("• Does the Right-to-Farm law, F.S. 823.14(6), limit rules for farm lighting? The notes found no state best-practice manual for lighting [LEVY-AG].", 9);
  gap(4);

  line("Evidence quality", 12, "bold");
  line("Calibration RMSE: not available (0 SQM stations). Tier 1 vs Tier 2 agreement: not run (Tier 2 is v3.0).", 9);
  for (const t of modelEvidence(m.e)) line(`• ${t}`, 9);
  gap(2);
  line("What checks each site (no site has a margin of error yet):", 9, "bold");
  for (const s of m.e.sites) line(siteEvidenceLine(s), 8, "normal", [90, 90, 90]);
  line(`Accuracy page: ${link("").split("#")[0]}#t=accuracy`, 8, "normal", [20, 70, 160]);
  line(`Every figure above links to the live scenario: ${link("")}`, 8, "normal", [20, 70, 160]);
  return doc;
}
