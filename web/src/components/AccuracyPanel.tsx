import type { ReactNode } from "react";
import { useData } from "../state/model";
import { ratio, versus } from "../engine/evidence";
import { Card } from "./ui";

const B = ({ children }: { children: ReactNode }) => <b className="text-star-100">{children}</b>;
const signed = (v: number | null | undefined) => (v == null ? "–" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}`);

/** JAY-30: one page on what the numbers rest on. Every figure is read from the data package. */
export default function AccuracyPanel() {
  const { e } = useData();
  const g = e.sanity.globe_at_night, m = e.growth_model, sf = e.physics.spectral_factors.direct;
  const cal = e.data_status.calibration;
  const kernel = Math.max(e.physics.kernel_fits.direct.max_rel_error, e.physics.kernel_fits.reflected.max_rel_error);
  return (
    <div className="space-y-3 text-xs text-star-300">
      <Card title="How accurate is this?">
        <p className="rounded-md border border-amber-400/50 bg-amber-400/10 p-2 text-amber-400">
          {cal.sqm_stations ? `${cal.sqm_stations} sky-quality meter stations are loaded; see the calibration record.` : "Not calibrated. No sky-quality meter has been set up for this project, so every sky value is a planning projection, not an observed outcome."}
        </p>
        <p className="mt-2">Use it to compare options and places. Don't cite a value here as a measurement of a site. Sky brightness is in magnitudes per square arcsecond (mag), where <B>a larger number is a darker sky</B> and
          1 mag is a factor of {ratio(1).toFixed(1)} in brightness.</p>
      </Card>

      <Card title="Measured, inferred, assumed">
        <ul className="list-disc space-y-1 pl-4">
          <li><B>Measured:</B> satellite night lights ({e.viirs ? `NASA VIIRS, ${e.viirs.years[0]}–${e.viirs.years[e.viirs.years.length - 1]}` : "VIIRS not loaded in this package"}), housing counts, roads, terrain, land records.</li>
          <li><B>Inferred:</B> how many fixtures there are, where they sit and how much light leaves them upward; the sky brightness that results.</li>
          <li><B>Assumed:</B> lamp types, shielding, haze and ground reflectance, mostly from published studies.</li>
        </ul>
      </Card>

      <Card title={`1. The fit: ${e.anchor.n_sites} reference sites`}>
        <p>One number, an overall brightness scale, was set so the model matches {e.anchor.n_sites} reference values as closely as it can. The typical miss is <B>{e.anchor.rmse_mag.toFixed(2)} mag</B>. Because the model was tuned to these sites, this is
          not a test of it, and it is <B>not the margin of error for any one site</B>.</p>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full" aria-label="Reference values, model values and nearby meter readings by site">
            <thead className="text-left text-star-500"><tr><th className="align-bottom font-normal">Site</th><th className="pl-2 text-right align-bottom font-normal">Reference</th><th className="pl-2 text-right align-bottom font-normal">Model</th>
              <th className="pl-2 text-right align-bottom font-normal">Model − ref.</th><th className="pl-2 text-right align-bottom font-normal">Model − meters within 5 km</th></tr></thead>
            <tbody>{e.sites.map((s) => (
              <tr key={s.id} className="border-t border-ink-700"><td className="pr-1">{s.name}</td><td className="pl-2 text-right tabular-nums">{s.seed_mag.toFixed(2)}</td><td className="pl-2 text-right tabular-nums">{s.model_mag.toFixed(2)}</td>
                <td className="pl-2 text-right tabular-nums">{signed(s.residual)}</td><td className="pl-2 text-right tabular-nums">{s.sqm_near ? `${signed(s.sqm_near.median_residual)} (${s.sqm_near.n})` : s.sqm_near === null ? "none" : "unknown"}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-1 text-star-500">Positive = the model is darker. Reference values are figures from the project's design document. No published reading was found behind any of them. Counts of readings in parentheses.</p>
      </Card>

      <Card title="2. The independent check: public meter readings">
        {g.n_sqm && g.median_residual_sqm !== null ? <>
          <p>{g.n_sqm} readings that volunteers took with sky-quality meters (Globe at Night, {g.sqm_first} to {g.sqm_last}) were never used in the fit. The model is a median <B>{versus(g.median_residual_sqm)}</B> them: the real sky
            was about {ratio(g.median_residual_sqm).toFixed(1)} times {g.median_residual_sqm > 0 ? "brighter" : "darker"} than modeled. {g.median_residual_sqm > 0 && <B>So the simulator probably makes skies look better than they are.</B>}</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li>Half of the readings fall within {g.mad_sqm?.toFixed(2)} mag of that median.</li>
            <li>They come from only {g.sqm_places} places, and {g.sqm_most_at_one_place} of the {g.n_sqm} from one of them. Giving each place one vote, the median is {signed(g.median_residual_by_place)} mag.</li>
            <li>Most were taken in the evening, before some lights go off. The {g.n_sqm_late} taken between midnight and 5 am, closer to the hours modeled, have a median of {signed(g.median_residual_sqm_late)} mag.</li>
          </ul>
        </> : <p>No public meter readings fall inside the map area, so nothing independent has checked the model.</p>}
      </Card>

      <Card title="3. The growth forecast">
        {m.median_ape_pct !== undefined ? <p>Trained on 2012–2018 and scored on 2024, which it never saw. Its typical error was <B>{m.median_ape_pct.toFixed(1)}%</B>, and simply assuming no change scored {m.nochange_median_ape_pct?.toFixed(1)}%, so for
          a typical place <B>it is barely better than "no change"</B>, and on total light it is no better. It does have some skill at ranking which places grow faster (correlation {m.rate_corr?.toFixed(2)}, where 1 is perfect and 0 is none). It also had a little hindsight: its maps of housing, roads and conservation land are today's. Treat 2034 values as a scenario in which recent growth
          continues.</p> : <p>This package has no held-out test of the forecast, so its skill is unknown.</p>}
      </Card>

      <Card title="4. What the satellite, meters and model leave out">
        <ul className="list-disc space-y-1 pl-4">
          <li><B>The satellite misses blue light.</B> VIIRS records roughly 500–900 nm, so it doesn't see the blue peak of white LEDs. A switch from sodium to LED can look like a dimming from orbit while the sky gets no darker.</li>
          <li><B>It passes about {String(e.seed.engine.viirs_overpass_local ?? "01:30")}</B>, so evening-only lighting such as ball fields is mostly missing.</li>
          <li><B>Color matters to the result.</B> Sky values here are for daytime (visual) sensitivity. For the same lumens, a 4000 K LED counts {(sf.V.LED4000 / sf.V.HPS).toFixed(2)} times a sodium lamp in that band, but {(sf.scotopic.LED4000 / sf.scotopic.HPS).toFixed(1)} times
            for dark-adapted eyes. Change the output band on the Scenario tab to see this.</li>
          <li><B>A meter's band is wider than the visual band</B>, so meter readings and model values are close but not identical quantities.</li>
          <li><B>The scattering shortcut</B> used to run in a browser departs from the full calculation by up to {(kernel * 100).toFixed(0)}%. Clouds, smoke and moonlight are not included.</li>
          <li><B>Light that scatters more than once is left out.</B> A check made for this project, not yet reviewed, suggests that five of the {e.anchor.n_sites} sites are 0.17 to 0.25 mag off because of it:
            Paynes Prairie, San Felasco and Rosemary Hill brighter than shown, downtown Gainesville and Chiefland darker.</li>
        </ul>
      </Card>

      <Card title="What would change this page">
        <p>Repeated meter readings at known places, taken on clear moonless nights and logged with their coordinates, with some sites held back to test the result. Until then the badge at the top of the screen stays.</p>
        <p className="mt-1 text-star-500">Data package {e.version}, {e.mode} mode, built {e.built}. Every reading and residual is listed in docs/sanity_check.md in the project repository.</p>
      </Card>
    </div>
  );
}
