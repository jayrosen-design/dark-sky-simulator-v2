import { useMemo, useState } from "react";
import { useData, computeModel } from "../state/model";
import { shareUrl, useStore } from "../state/store";
import { DEFAULT_PARAMS } from "../engine/scenario";
import { POLICIES } from "../engine/levy";
import { versus } from "../engine/evidence";
import { Card } from "./ui";

const REPO = "https://github.com/jayrosen-design/dark-sky-simulator-v2/blob/main/docs/observing/";
const YEARS = 10;

/** JAY-32: an astronomer's way in. What the model says about the two observing sites, what it rests on, and what would test it. */
export default function UfPanel() {
  const d = useData();
  const { e } = d;
  const params = useStore((s) => s.params);
  const replace = useStore((s) => s.replaceParams);
  const setTab = useStore((s) => s.setTab);
  const [copied, setCopied] = useState(false);
  // Today, ten years on with nothing done, and ten years on with the Levy protection zones.
  const m = useMemo(() => computeModel({ ...d, basis: null }, { ...POLICIES.find((p) => p.id === "protect")!.params, growth_baseline: "trend", growth_years: YEARS }, "V"), [d]);
  const sites = e.sites.filter((s) => s.reference);
  const of = (id: string) => m.sites.find((s) => s.id === id)!;
  const g = e.growth_model, gan = e.sanity.globe_at_night;
  const num = (v: number | null) => (v === null ? (d.growth30 ? "–" : "loading") : v.toFixed(2));
  const row = (name: string, f: (s: (typeof sites)[number]) => string) => (
    <tr className="border-t border-ink-700 align-top"><th scope="row" className="py-1 pr-2 text-left font-normal text-star-300">{name}</th>
      {sites.map((s) => <td key={s.id} className="py-1 pl-2 text-right tabular-nums text-star-100">{f(s)}</td>)}</tr>
  );
  return (
    <div className="space-y-3 text-xs text-star-300">
      <Card title="For astronomers: Rosemary Hill and Chiefland">
        <p>How dark does this model think the two observing sites are, what is that based on, and what would test it?</p>
        <p className="mt-1 rounded-md border border-amber-400/50 bg-amber-400/10 p-2 text-amber-400">Not calibrated, and not reviewed or endorsed by the University of Florida or the Chiefland Astronomy Village.</p>
      </Card>

      <Card title="Reported and modeled" right={<span className="text-[11px] text-star-500">zenith, mag/arcsec²</span>}>
        <table className="w-full" aria-label="Reference, modeled and forecast sky brightness at the two observing sites">
          <thead><tr className="align-bottom text-star-500"><td />{sites.map((s) => <th key={s.id} scope="col" className="pl-2 text-right font-normal">{s.name}</th>)}</tr></thead>
          <tbody>
            {row("Reference value (source not found)", (s) => s.seed_mag.toFixed(2) + (s.seed_range ? ` (${s.seed_range[0].toFixed(2)}–${s.seed_range[1].toFixed(2)})` : ""))}
            {row("Model today, 1–4 am", (s) => of(s.id).baseMag.toFixed(2))}
            {row("Public meter readings within 5 km", (s) => (s.sqm_near ? `${s.sqm_near.n}, median ${s.sqm_near.median_obs.toFixed(2)}` : s.sqm_near === null ? "none" : "unknown"))}
            {row(`Model in ${YEARS} years, nothing done`, (s) => num(of(s.id).futureBaseMag))}
            {row(`Model in ${YEARS} years, protection zones`, (s) => num(of(s.id).futureScnMag))}
          </tbody>
        </table>
        <p className="mt-2 text-star-500">A larger number is a darker sky. The zones are hypothetical (see the <button className="text-amber-400 underline" onClick={() => setTab("levy")}>Levy page</button>).</p>
      </Card>

      <Card title="Before you rely on these">
        <ul className="list-disc space-y-1 pl-4">
          <li>The model was scaled to fit {e.anchor.n_sites} reference values that include these two, so agreeing with them proves nothing.</li>
          {gan.n_sqm && gan.median_residual_sqm !== null ? <li>Against {gan.n_sqm} public meter readings elsewhere in the region, it is a median {versus(gan.median_residual_sqm)} the readings.</li> : <li>No public meter readings are available to check it against.</li>}
          {g.median_ape_pct !== undefined && g.nochange_median_ape_pct !== undefined && <li>The growth forecast was barely better than assuming no change when tested on 2024 ({g.median_ape_pct.toFixed(1)}% typical error against {g.nochange_median_ape_pct.toFixed(1)}%). Treat the ten-year rows as a what-if.</li>}
          <li>It covers the zenith only, on clear nights without a Moon. It doesn't model sky glow near the horizon, seeing or transparency.</li>
        </ul>
        <button className="mt-2 text-amber-400 underline" onClick={() => setTab("accuracy")}>Full accuracy page</button>
      </Card>

      <Card title="Next step: test it">
        <p>Past sky-quality readings from Rosemary Hill, with dates, would help most. Failing that, a small pilot: three sites, one meter, nine clear nights. The draft protocol sets the pass marks before anyone observes.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <a className="rounded-md bg-amber-400 px-3 py-1.5 font-semibold text-ink-950" href={`${REPO}uf-pilot-protocol.md`} target="_blank" rel="noreferrer">Read the draft protocol</a>
          <button className="rounded-md bg-ink-700 px-3 py-1.5 hover:bg-ink-600" onClick={() => setTab("observatory")}>Compare candidate sites</button>
          <button className="rounded-md bg-ink-700 px-3 py-1.5 hover:bg-ink-600" onClick={() => setTab("brief")}>PDF brief</button>
          <button className="rounded-md bg-ink-700 px-3 py-1.5 hover:bg-ink-600" onClick={() => { void navigator.clipboard.writeText(shareUrl(params, undefined, "uf")).then(() => setCopied(true)); }}>{copied ? "Link copied" : "Copy link"}</button>
          <button className="rounded-md bg-ink-800 px-3 py-1.5 hover:bg-ink-700" onClick={() => setTab("scenario")}>All controls</button>
          <button className="rounded-md bg-ink-800 px-3 py-1.5 hover:bg-ink-700" onClick={() => replace({ ...DEFAULT_PARAMS })}>Reset</button>
        </div>
      </Card>
    </div>
  );
}
