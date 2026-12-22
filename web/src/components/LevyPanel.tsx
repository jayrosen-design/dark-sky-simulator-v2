import { useMemo, useState } from "react";
import { useData, computeModel } from "../state/model";
import { shareUrl, useStore } from "../state/store";
import { CASES, comparePolicy, POLICIES, policyOf, type CaseId, type Money, type PolicyId } from "../engine/levy";
import { Card, fmtInt, Seg } from "./ui";

const B = "font-semibold text-star-100";
/** Two significant figures, because the light counts are a desk estimate. The Costs tab and the PDF keep the full figure. */
const fmtUsd = (v: number) => { const r = Number(v.toPrecision(2)); return r >= 1e6 ? `$${(r / 1e6).toFixed(1)}M` : r >= 1e4 ? `$${fmtInt(r / 1000)}K` : `$${fmtInt(r)}`; };
const range = (a: number, b: number) => (Math.round(a) === Math.round(b) ? "" : `${fmtUsd(Math.min(a, b))} to ${fmtUsd(Math.max(a, b))}`);
const payback = (m: Money) => (m.paybackYears === null ? "none" : m.paybackYears > 50 ? "over 50 yr" : `${m.paybackYears.toFixed(0)} yr`);
const cases = Object.keys(CASES) as CaseId[];

/** JAY-29/32: a County reader's way in. The comparison, the money, what isn't known, and what to do next. */
export default function LevyPanel() {
  const d = useData();
  const params = useStore((s) => s.params);
  const replace = useStore((s) => s.replaceParams);
  const setTab = useStore((s) => s.setTab);
  const [copied, setCopied] = useState(false);
  const rows = useMemo(() => POLICIES.map((p) => ({ ...p, c: comparePolicy(computeModel({ ...d, basis: null }, p.params, "V")) })), [d]);
  const picked = policyOf(params);
  const cur = rows.find((r) => r.id === picked);
  const zero = (n: number, s: string) => (Math.round(n) === 0 ? "–" : s);
  const line = (name: string, f: (r: (typeof rows)[number]) => { main: string; sub?: string }) => (
    <tr className="border-t border-ink-700 align-top"><th scope="row" className="py-1 pr-2 text-left font-normal text-star-300">{name}</th>
      {rows.map((r) => { const v = f(r); return <td key={r.id} className={`py-1 pl-2 text-right tabular-nums ${r.id === picked ? "bg-ink-800 text-star-100" : ""}`}>{v.main}{v.sub && <span className="block text-[10px] text-star-500">{v.sub}</span>}</td>; })}
    </tr>
  );

  return (
    <div className="space-y-3 text-xs text-star-300">
      <Card title="Levy County: three lighting options">
        <p>What could the County do about its night sky, what might it cost, and how much would it help? Pick an option to see it on the map.</p>
        <p className="mt-1 rounded-md border border-amber-400/50 bg-amber-400/10 p-2 text-amber-400">A draft for County staff to correct. It isn't a budget, an engineering estimate or County policy, and no County office has reviewed it.</p>
        <div className="mt-2"><Seg label="Lighting option" value={picked ?? ("" as PolicyId)} onChange={(id) => replace(POLICIES.find((p) => p.id === id)!.params)} options={POLICIES.map((p) => ({ value: p.id, label: p.label }))} /></div>
        <p className="mt-2">{cur ? cur.what : "The map shows your own settings. Pick an option to compare."}</p>
      </Card>

      <Card title="Side by side">
        <table className="w-full" aria-label="Levy County lighting options compared">
          <thead><tr className="align-bottom text-star-500"><td />{rows.map((r) => <th key={r.id} scope="col" className="pl-2 text-right font-normal">{r.label}</th>)}</tr></thead>
          <tbody>
            {line("Public lights changed", (r) => { const l = r.c.lights; return { main: zero(l.chiefland + l.outside + l.sports, fmtInt(l.chiefland + l.outside + l.sports)) }; })}
            {line("Private lights changed", (r) => ({ main: zero(r.c.lights.private, fmtInt(r.c.lights.private)) }))}
            {line("Public cost", (r) => ({ main: zero(r.c.money.base.capex, fmtUsd(r.c.money.base.capex)), sub: range(r.c.money.high.capex, r.c.money.low.capex) }))}
            {line("Public savings a year", (r) => ({ main: zero(r.c.money.base.netUsd, fmtUsd(r.c.money.base.netUsd)), sub: range(r.c.money.low.netUsd, r.c.money.high.netUsd) }))}
            {line("Pays for itself in", (r) => ({ main: r.c.money.base.capex ? payback(r.c.money.base) : "–", sub: r.c.money.base.capex ? `${payback(r.c.money.high)} to ${payback(r.c.money.low)}` : undefined }))}
            {line("Cost to private owners", (r) => ({ main: zero(r.c.privateCost.base, fmtUsd(r.c.privateCost.base)), sub: range(r.c.privateCost.low, r.c.privateCost.high) }))}
            {rows[0].c.sites.map((s, i) => <SiteRow key={s.id} name={s.name} rows={rows.map((r) => ({ id: r.id, base: r.c.sites[i].baseMag, scn: r.c.sites[i].scnMag }))} picked={picked} />)}
          </tbody>
        </table>
        <p className="mt-2 text-star-500">Sky rows: zenith brightness in mag/arcsec², where a larger number is darker, and the change from today. Lights outside Levy County stay as they are. Growth isn't included.</p>
        <p className="mt-1 text-star-500">The changes at the two observing sites are small next to the model's own error (see the <button className="text-amber-400 underline" onClick={() => setTab("accuracy")}>Accuracy page</button>), so read them as a ranking of options, not as a promise.</p>
      </Card>

      {cur && cur.id !== "none" && (
        <Card title={`The money, three ways: ${cur.label.toLowerCase()}`}>
          <table className="w-full" aria-label="Public cost and savings in the low, middle and high cases">
            <thead><tr className="text-star-500"><td />{cases.map((c) => <th key={c} scope="col" className="pl-2 text-right font-normal">{CASES[c].label}</th>)}</tr></thead>
            <tbody>{([["Cost", (m) => fmtUsd(m.capex)], ["Energy bill, a year", (m) => fmtUsd(m.energyUsd)], ["Maintenance, a year", (m) => fmtUsd(m.maintenanceUsd)], ["Net savings, a year", (m) => fmtUsd(m.netUsd)],
              ["Pays for itself in", payback], ["Energy saved, a year", (m) => `${fmtInt(m.kwh)} kWh`]] as [string, (m: Money) => string][]).map(([k, f]) => (
              <tr key={k} className="border-t border-ink-700"><th scope="row" className="py-1 pr-2 text-left font-normal">{k}</th>{cases.map((c) => <td key={c} className="pl-2 text-right tabular-nums">{f(cur.c.money[c])}</td>)}</tr>))}
            </tbody>
          </table>
          <ul className="mt-2 list-disc space-y-1 pl-4">{cases.map((c) => <li key={c}><span className={B}>{CASES[c].label}:</span> {CASES[c].what}</li>)}</ul>
          <p className="mt-2">Public lights only: {fmtInt(cur.c.lights.chiefland)} in Chiefland, {fmtInt(cur.c.lights.outside)} outside it{cur.c.lights.sports ? ` and ${fmtInt(cur.c.lights.sports)} at sports fields` : ""}. {cur.id === "replace"
            ? "The cost is the full price of each new light. Lights due for replacement would be bought anyway, so the extra cost of choosing shielded ones is likely much smaller."
            : "What private owners pay is listed apart and never counted as a County cost or saving."}</p>
        </Card>
      )}

      <Card title="What nobody has confirmed">
        <ul className="list-disc space-y-1 pl-4">
          <li><span className={B}>How many lights there are.</span> The 3,135 street lights in Levy County (285 in Chiefland, 2,850 elsewhere) are a desk estimate from population, not a count. If the real number is half that, the public costs and savings halve too.</li>
          <li><span className={B}>Who owns them.</span> The estimate's own source says the utilities own most of them. Then a saving reaches the County only if a new rate is agreed. That's why the low case is so different.</li>
          <li><span className={B}>What a saving is worth.</span> Clay Electric and CFEC charge a flat price per light, and Duke bills unmetered lights as if they burn at full power all night, so dimming alone lowers no bill here. Duke's rates change again in January 2027. Williston runs its own electric utility, which isn't in the model.</li>
          <li><span className={B}>What the County can require.</span> The draft 2050 plan says the County "may implement dark-sky lighting standards" (Policy 8.5, May 2026 draft). In October 2026 the plan was reported on its way to the state for review; whether that wording is in it isn't confirmed. Utility and state road lights would need an agreement with their owner either way.</li>
        </ul>
        <a className="mt-2 inline-block text-amber-400 underline" href="https://github.com/jayrosen-design/dark-sky-simulator-v2/blob/main/docs/levy/README.md" target="_blank" rel="noreferrer">Every source, and what is still missing</a>
      </Card>

      <Card title="Next step">
        <p>One spreadsheet from each lighting owner would replace the guesses above. A row can be a group of lights, and "unknown" is a fine answer.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <a className="rounded-md bg-amber-400 px-3 py-1.5 font-semibold text-ink-950" href="levy-lighting-data-request.csv" download>Download the data request (CSV)</a>
          <button className="rounded-md bg-ink-700 px-3 py-1.5 hover:bg-ink-600" onClick={() => setTab("brief")}>PDF of this option</button>
          <button className="rounded-md bg-ink-700 px-3 py-1.5 hover:bg-ink-600" onClick={() => { void navigator.clipboard.writeText(shareUrl(params, undefined, "levy")).then(() => setCopied(true)); }}>{copied ? "Link copied" : "Copy link"}</button>
          <button className="rounded-md bg-ink-800 px-3 py-1.5 hover:bg-ink-700" onClick={() => setTab("scenario")}>All controls</button>
          <button className="rounded-md bg-ink-800 px-3 py-1.5 hover:bg-ink-700" onClick={() => replace(POLICIES[0].params)}>Reset</button>
        </div>
      </Card>
    </div>
  );
}

function SiteRow({ name, rows, picked }: { name: string; rows: { id: PolicyId; base: number; scn: number }[]; picked: PolicyId | null }) {
  return (
    <tr className="border-t border-ink-700 align-top"><th scope="row" className="py-1 pr-2 text-left font-normal text-star-300">{name}</th>
      {rows.map((r) => <td key={r.id} className={`py-1 pl-2 text-right tabular-nums ${r.id === picked ? "bg-ink-800 text-star-100" : ""}`}>{r.scn.toFixed(2)}{r.id !== "none" && <span className="block text-[10px] text-star-500">+{(r.scn - r.base).toFixed(2)}</span>}</td>)}
    </tr>
  );
}
