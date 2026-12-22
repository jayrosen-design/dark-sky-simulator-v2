import { useEffect, useRef } from "react";
import { useData } from "../state/model";
import { fmtInt } from "./ui";

// 0A.5: what v2.0 must say honestly.
export default function About({ onClose, onAccuracy }: { onClose: () => void; onAccuracy: () => void }) {
  const { e } = useData();
  const t = e.trend_seed["12001"];
  const inv = e.inventory.by_group;
  // A native modal dialog: Escape closes it, Tab stays inside it, and closing returns to the button that opened it.
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} onClose={onClose} onClick={(ev) => { if (ev.target === ref.current) close(); }} aria-label="About this simulator"
      className="mx-auto mb-0 mt-auto w-full max-w-2xl bg-transparent p-0 text-star-100 backdrop:bg-black/60 sm:my-auto">
      <div className="max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-ink-700 bg-ink-900 p-4 text-sm sm:rounded-2xl">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">About Dark Sky Simulator v2.0</h2>
          <button onClick={close} className="rounded px-2 text-star-300 hover:bg-ink-800" aria-label="Close">✕</button>
        </div>
        <div className="space-y-3 text-star-300">
          <p className="rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-amber-400">
            Skyglow values are <b>uncalibrated projections</b> from modeled light sources and literature coefficients. Streetlight counts for utilities are
            <b> modeled estimates</b>. Bortle labels are bands on a computed magnitude. Nothing is tuned to a sky-meter reading; public ones are only a check.{" "}
            <button className="underline" onClick={onAccuracy}>How accurate is it?</button>
          </p>
          <section>
            <h3 className="font-semibold text-star-100">How it works</h3>
            <p>A Garstang single-scattering model (Rayleigh + aerosol, Earth curvature, 100 km cutoff, summer/winter turbidity averaged) is computed offline and fitted to a
              distance kernel (max fit error {Math.max(e.physics.kernel_fits.direct.max_rel_error, e.physics.kernel_fits.reflected.max_rel_error) * 100 < 10 ? "under 10%" : "≈10%"}).
              Direct uplight and ground-reflected light get separate kernels, so shielding changes distant skyglow more than nearby. Five spectral bands weight each lamp type.
              The browser recombines {e.components.length} precomputed basis layers for any control setting.</p>
          </section>
          <section>
            <h3 className="font-semibold text-star-100">Where the light comes from ({e.mode === "seed" ? "seed mode" : "VIIRS mode"})</h3>
            {e.mode === "seed" ? (
              <p>NASA VIIRS radiance is not loaded yet (it needs Google Earth Engine credentials). Until then, public streetlights are placed on the OpenStreetMap
                road network ({fmtInt(e.osm_roads.segments)} segments, {fmtInt(e.osm_roads.lit_yes)} tagged lit) using the PRD 6.5 counts by owner for Alachua and Levy and
                derived rates for the six neighbors ({e.public_rates.urban_per_hu.toFixed(3)} per urban and {e.public_rates.rural_per_hu.toFixed(3)} per rural home);
                private light follows Census 2020 housing. One global brightness scale is fitted to the corpus
                site values (RMSE {e.anchor.rmse_mag.toFixed(2)} mag over {e.anchor.n_sites} sites); that is a sanity fit, not a calibration.</p>
            ) : <p>Private light and light from outside the eight counties are placed by NASA VIIRS VNP46A2 2024 annual median radiance (minus each year's
                airglow background) instead of Census housing; public streetlights stay on the OpenStreetMap road network, and fixture counts still come from the
                inventories and Census. One global brightness scale is fitted to the corpus site values (RMSE {e.anchor.rmse_mag.toFixed(2)} mag over {e.anchor.n_sites} sites);
                that is a sanity fit, not a calibration.</p>}
            <table className="mt-2 w-full text-xs">
              <thead className="text-left text-star-500"><tr><th className="font-normal">County</th><th className="font-normal">Group</th><th className="text-right font-normal">Fixtures</th><th className="text-right font-normal">Confidence</th></tr></thead>
              <tbody>{inv.map((r) => (
                <tr key={r.county + r.group} className="border-t border-ink-700"><td>{e.county_names[r.county]}</td><td>{r.group}</td><td className="text-right tabular-nums">{fmtInt(r.n)}</td><td className="text-right tabular-nums">{r.confidence.toFixed(2)}</td></tr>
              ))}</tbody>
            </table>
          </section>
          <section>
            <h3 className="font-semibold text-star-100">Measured trend</h3>
            <p>{t ? `Calibrated radiance in Alachua County rose +${t.measured.county_black_marble_pct}% (NASA Black Marble) to +${t.measured.county_eog_pct}% (NOAA EOG) from 2013 to 2024, and about +${t.measured.gainesville_pct}% around Gainesville. `
              + `The +${t.epac.region_pct}% (lit area ${t.epac.region_lit_area_pct[0]}% → ${t.epac.region_lit_area_pct[1]}%) in the County's January 2026 EPAC presentation [AC-EPAC] comes from night-lights map screenshots covering a 212 × 131 km region around the county, where NOAA's radiance rose +${t.measured.region_eog_pct}% (docs/adr/0013). ` : ""}
              {e.viirs
                ? `This package's VNP46A2 series (first vs last three years): ${Object.entries(e.viirs.county_pct_change).map(([f, v]) => `${e.county_names[f]} ${v >= 0 ? "+" : ""}${v.toFixed(1)}%`).join(", ")}.`
                : "Levy County has no published trend; per-pixel trends for both counties appear here once the VIIRS series is loaded."}</p>
          </section>
          <section>
            <h3 className="font-semibold text-star-100">What turns projections into evidence (v3.0)</h3>
            <p>Sky-quality meter stations (≥ 5 per county, RMSE ≤ 0.25 mag), utility fixture inventories under data-sharing agreements (GRU, Duke, Clay, CFEC),
              locally fit VIIRS LED correction, and ILLUMINA Tier 2 runs. See the PRD/TRD Sections 5–8.</p>
          </section>
          <p className="text-xs text-star-500">Data package {e.version}, built {e.built}. Basemap © OpenMapTiles © OpenStreetMap contributors (OpenFreeMap). Census TIGER/Line, FNAI Florida Conservation Lands, USGS 3DEP.
            Stars: Yale Bright Star Catalogue. Milky Way: NASA/Goddard Scientific Visualization Studio, from ESA/Gaia/DPAC data. Planets: JPL approximate positions.
            v1: doi.org/10.5281/zenodo.17252185 · Jay Rosen, University of Florida.
            Also on this mapping platform: <a className="text-glow-400 underline" href="../wildsight/">WildSight Planner</a> (roadside wildlife-detection planning) and
            the <a className="text-glow-400 underline" href="../public-art/">Public Art Policy Simulator</a> (Chapter 5.5 Art in Public Places planning). <a className="text-glow-400 underline" href="../">All apps</a>.</p>
        </div>
      </div>
    </dialog>
  );
}
