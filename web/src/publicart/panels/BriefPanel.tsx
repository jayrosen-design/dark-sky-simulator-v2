// Brief: a PDF for the Trust or the Commission. It opens with the planning-estimate sentence; every figure links back
// to this scenario with the field highlighted; exploratory items are kept out.
import { useState } from "react";
import SavedScenarios, { type Figure } from "../../shared/SavedScenarios";
import { shareHref } from "../../shared/share";
import { Card, fmtInt, fmtUsd } from "../../shared/ui";
import { pdfWriter } from "../../shared/pdf";
import { siteToday } from "../../shared/sky";
import { CATEGORY_LABEL, defaultPolicy, type PolicyParams } from "../engine/ledger";
import { scenarioKpis, type Model } from "../model";
import { encodeScenario, readScenario, shareUrl, usePaps, type Tab } from "../state";

export const OPENING = "These outputs are planning estimates from public data and editable assumptions, not observed outcomes.";

export function briefFigures(m: Model, code: PolicyParams["code"]) {
  const k = m.kpi, draft = code === "draft";
  return [
    { label: `Capital for public art (${draft ? "Trust draft" : "1989 code"})`, value: `${fmtUsd(k.capital)} over the program`, field: "kpi.capital", tab: "policy" as Tab },
    { label: "Same program under the 1989 code", value: fmtUsd(k.capital89), field: "kpi.capital", tab: "policy" as Tab },
    { label: "Conservation reserve at the end", value: draft ? fmtUsd(k.reserve) : "no reserve", field: "kpi.reserve", tab: "conservation" as Tab },
    { label: "Care not covered", value: fmtUsd(k.shortfall), field: "kpi.reserve", tab: "conservation" as Tab },
    { label: "Daily visual impressions", value: fmtInt(k.dvi), field: "kpi.dvi", tab: "activity" as Tab },
    { label: "New county spending, proposals", value: m.proposals.length ? `${fmtUsd(k.visitorNew[1])}/yr (${fmtUsd(k.visitorNew[0])} to ${fmtUsd(k.visitorNew[2])})` : "no proposed works", field: "kpi.visitor", tab: "economics" as Tab },
    { label: "East Gainesville within 1/2 mile", value: `${Math.round(k.eastCoverage * 100)}% of residents (parity ${k.eastParity.toFixed(2)})`, field: "kpi.east", tab: "equity" as Tab },
  ];
}

/** The rows of the comparison table. */
export function comparedFigures(k: Omit<Model["kpi"], "dvi" | "dviProposed">, code: PolicyParams["code"], works: number): Figure[] {
  return [
    { label: "Money for public art", value: fmtUsd(k.capital) },
    { label: "Reserve at the end", value: code === "draft" ? fmtUsd(k.reserve) : "none" },
    { label: "Care not covered", value: fmtUsd(k.shortfall) },
    { label: "Proposed works", value: String(works) },
    { label: "New spending a year", value: works ? fmtUsd(k.visitorNew[1]) : "–" },
    { label: "East Gainesville near art", value: `${Math.round(k.eastCoverage * 100)}%` },
  ];
}

export default function BriefPanel({ m }: { m: Model }) {
  const { policy, openScenario } = usePaps();
  const seed = m.data.meta.seed;
  const [busy, setBusy] = useState(false);
  const figs = briefFigures(m, policy.code);
  const exportPdf = async () => {
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "letter" });
      const { line, linked, gap } = pdfWriter(doc);
      line(OPENING, 12, "bold", [110, 60, 160]);
      line("The artwork registry is hand-compiled from public sources plus facts from the Public Art Archive (Creative West), not the City's official inventory. The capital program is illustrative. Walking and biking volumes are a rough model fitted to 24 counted places.", 9, "normal", [90, 90, 90]);
      gap(6);
      line("Public Art Policy Simulator - briefing sheet", 16, "bold");
      line(`Gainesville, Florida · Chapter 5.5 Art in Public Places · generated ${siteToday()} · data built ${m.data.meta.built}`, 9, "normal", [90, 90, 90]);
      gap(6);
      line("Scenario", 12, "bold");
      const P = policy, D = defaultPolicy(m.data.meta.seed);
      const asWritten = P.capDraft === D.capDraft && P.indexCpi === D.indexCpi && P.reserveShare === D.reserveShare;
      line(P.code === "draft" ? `Trust discussion draft (Aug 31 2026)${asWritten ? "" : ", with settings changed in this scenario"}: cap ${fmtUsd(P.capDraft)}${P.indexCpi ? ", indexed to CPI-U from Oct 1 2027 and rounded to $5,000" : ""}; ${Math.round(P.reserveShare * 100)}% of unrestricted allocations to the Conservation Reserve; restricted funds ${P.restrictedMode === "segregate" ? "in their own sub-accounts" : "excluded"}.`
        : "Chapter 5.5 as adopted (1989): 1% of the construction budget, capped at $100,000 per project; no conservation reserve.", 10);
      line(`Horizon ${P.horizon} years; projects counted: ${P.categories.map((c) => CATEGORY_LABEL[c] ?? c).join(", ")}. ${m.proposals.length} proposed work${m.proposals.length === 1 ? "" : "s"} in the scenario.`, 10);
      gap(4);
      line("Key figures (each links to this scenario)", 12, "bold");
      for (const f of figs) linked(f.label, f.value, shareUrl(f.field, f.tab));
      if (P.code === "draft" && P.reserveShare > 0 && !m.kpi.reserveIn) line("The reserve fills only from unrestricted money, and this sample program has none.", 9, "normal", [90, 90, 90]);
      gap(4);
      line("City residents living within half a mile of public art", 12, "bold");
      line(`Citywide ${Math.round(m.eq.city.share * 100)}% (${fmtInt(m.eq.city.covered)} of ${fmtInt(m.eq.city.pop)}), low-income block groups ${Math.round(m.eq.low.share * 100)}%, East Gainesville ${Math.round(m.eq.east.share * 100)}%. Straight-line distance; it does not mean there is an accessible walking route.`, 10);
      if (m.proposals.length) line(`Newly reached by the proposed works: ${fmtInt(m.eq.city.covered - m.eqBase.city.covered)} residents, ${fmtInt(m.eq.east.covered - m.eqBase.east.covered)} of them in East Gainesville.`, 10);
      gap(4);
      line("What the draft changes, as written", 12, "bold");
      for (const s of ["Raises the single-project cap from $100,000 (1989) to $300,000 and indexes it to CPI-U.", "Sets aside 15% of unrestricted allocations for professional conservation, carried forward year to year.",
        "Clarifies pooling and off-site use, which the 1989 code already allows, and keeps restricted sources in separate accounts.", "Clarifies that contemporary and new-media art is covered, with upkeep documentation for digital and kinetic works.", "Adds visibility, accessibility, geographic distribution and community context to selection, and a public inventory.", "Says a permanent work should be moved, altered or removed only through a documented review, with notice to the artist when reasonably practicable."]) line(`• ${s}`, 10);
      gap(4);
      line("Not modeled here as policy: GRU/enterprise funds, a Chapter 30 developer incentive, and City-County coordination are left to staff and legal study (see the app's Staff study tab).", 9, "normal", [90, 90, 90]);
      line(`Scenario link: ${shareUrl()}`, 8, "normal", [20, 70, 160]);
      doc.save(`public-art-brief-${siteToday()}.pdf`);
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <Card title="Briefing sheet (PDF)">
        <p className="text-xs font-semibold text-[#b79cff]">{OPENING}</p>
        <ul className="mt-2 space-y-1 text-xs">{figs.map((f) => <li key={f.label} className="flex justify-between gap-2"><span className="text-star-300">{f.label}</span><span className="tabular-nums text-star-100">{f.value}</span></li>)}</ul>
        <div className="mt-3 flex gap-2">
          <button disabled={busy} onClick={exportPdf} className="rounded-md bg-[#b79cff] px-3 py-1.5 text-sm font-semibold text-ink-950 disabled:opacity-60">{busy ? "Building…" : "Download PDF brief"}</button>
          <button onClick={() => navigator.clipboard?.writeText(shareUrl())} className="rounded-md bg-ink-800 px-3 py-1.5 text-sm text-star-100 hover:bg-ink-700">Copy scenario link</button>
        </div>
      </Card>
      <SavedScenarios app="public-art" data={m.data} encode={encodeScenario} open={(s) => openScenario(readScenario(s, seed)!)} href={(s) => shareHref(s, undefined, "brief", m.data.meta.built)}
        now={[{ name: "Now set", figures: comparedFigures(m.kpi, policy.code, m.proposals.length) }]}
        work={(s) => {
          const q = readScenario(s, seed);
          return q && { figures: comparedFigures(scenarioKpis(m.data, q), q.policy.code, q.proposals.length),
            says: `${q.policy.code === "draft" ? `Trust draft, cap ${fmtUsd(q.policy.capDraft)}, ${Math.round(q.policy.reserveShare * 100)}% reserve` : "1989 code"}; ${q.policy.horizon} years; ${q.proposals.length} proposed work${q.proposals.length === 1 ? "" : "s"}` };
        }}
        note="Money is for the sample building program, not a budget. New spending is the middle estimate; its range is wide (Economics tab)." />
    </div>
  );
}
