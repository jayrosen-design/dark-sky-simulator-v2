// The January 2027 scripts, one-page briefs and one-pager (publicart/docs) quote figures from this app. Each one is
// recomputed here from the built data and default settings, so a data or model change can't leave a handout wrong.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fmtInt, fmtUsd } from "../../shared/ui";
import { COMMISSION_EXAMPLE, commissionPaths, GRANT_EXAMPLE, grantDelay } from "../engine/county";
import { defaultEcon, program } from "../engine/economics";
import { cellIndex } from "../engine/impressions";
import { defaultPolicy, ledger } from "../engine/ledger";
import { sideBySide } from "../engine/proposals";
import { crossed, DEMO_DATE, DEMO_SITE, demoWork, surroundings } from "../engine/streatery";
import { contextOf, yearRound } from "../model";
import { proposalArt } from "../state";
import type { Pkg } from "../types";
import { cpi, meta, seed } from "./fixtures";

const json = (n: string) => JSON.parse(readFileSync(new URL(`../../../public/public-art/data/${n}`, import.meta.url), "utf-8"));
const doc = (n: string) => readFileSync(new URL(`../../../../publicart/docs/${n}`, import.meta.url), "utf-8").replace(/\s+/g, " ");
const day = (iso: string, month: "long" | "short") => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month, day: "numeric", timeZone: "UTC", ...(month === "short" ? { year: "numeric" } : {}) });
const quotes = (name: string, figures: string[]) => { const t = doc(name); expect(figures.filter((f) => !t.includes(f)), name).toEqual([]); };

const roads = json("roads.json");
const data = { meta, cells: json("cells.json"), roads: roads.rows.map(([cls, name, mph, aadt, fdot, coords]: unknown[]) => ({ cls, name, mph, aadt, fdot: !!fdot, coords })),
  equity: json("equity.geojson"), counters: json("counters.geojson"), streetlights: json("streetlights.json").rows } as unknown as Pkg;

describe("Figures quoted in the City talk", () => {
  const P = defaultPolicy(seed), { old, draft } = sideBySide({ eligible: 30e6, fy: 2027, restricted: false }, P, seed, cpi);
  const { ctx, frame, days } = contextOf(data), E = defaultEcon(seed), w = yearRound(proposalArt(demoWork()), ctx, DEMO_DATE.y);   // the date the Streatery views use
  const spend = program([w], frame, days, seed, E), range = [spend.low, spend.base, spend.high].map((e) => fmtUsd(e.netNew));
  const T = crossed(data.cells.cols.ped[cellIndex(data.cells, DEMO_SITE.lon, DEMO_SITE.lat)], w.stops, w.dwellMin / w.stops, days, seed, E);
  const stops = [T.ordinary.with.stops, T.market.with.stops].map(fmtInt);
  const factor = `factor of ${meta.report.pedestrian_model.error.street.typical.toFixed(1)}`, counter = `${surroundings(data).counter.metres} meters`;
  const building = [draft.raw, old.alloc, draft.alloc, draft.reserve].map(fmtUsd), left = fmtUsd(draft.onsite + draft.pooled);

  it("match the script, the brief and the one-pager", () => {
    quotes("january-2027/city-trust-talk.md", [...building, left, `about ${stops[0]} stops`, `about ${stops[1]} on a market`, factor, counter,
      `about ${fmtUsd(Math.round(spend.base.netNew / 100) * 100)} a year`, `about ${fmtUsd(Math.round(spend.low.netNew / 10) * 10)} to about ${fmtUsd(Math.round(spend.high.netNew / 1000) * 1000)}`]);
    quotes("january-2027/city-trust-brief.html", [...building, left, ...stops.map((s) => `<td>${s}</td>`), factor, counter, `${range[1]} a year`, `${range[0]} to ${range[2]}`,
      fmtInt(T.ordinary.with.passing), fmtInt(T.market.with.passing)]);
    quotes("one-pager.html", [building[1], building[2], building[3], factor, `${range[0]} to ${range[2]}`]);
    quotes("adr/0006-spending-model-and-january-demos.md", [`${range[1]} new to the county (${fmtUsd(spend.base.nearby)} nearby)`, `${range[0]} to ${range[2]}`]);
  });

  it("the sample program leaves the reserve empty unless surtax counts as unrestricted", () => {
    const { projects } = json("cip.json"), reserve = (surtaxRestricted: boolean) => ledger(projects, { ...P, surtaxRestricted }, seed, cpi).totals.reserveIn;
    expect(reserve(true)).toBe(0);
    quotes("january-2027/city-trust-talk.md", [`about ${fmtUsd(Math.round(reserve(false) / 1000) * 1000)} over five years`]);
  });
});

describe("Figures quoted in the County talk", () => {
  it("match the script and the brief", () => {
    const paths = commissionPaths(COMMISSION_EXAMPLE), late = [0, 30, 60, 90].map((delayDays) => grantDelay({ ...GRANT_EXAMPLE, delayDays }));
    const x = COMMISSION_EXAMPLE, weeks = `${x.contractWeeks + x.designWeeks + x.fabricationWeeks + x.installWeeks} weeks`;
    quotes("january-2027/county-arts-council-talk.md", [weeks, ...paths.map((p) => day(p.installed, "long")), ...paths.slice(1).map((p) => fmtUsd(p.addedCost)),
      fmtUsd(late[2].totals.award), fmtUsd(late[2].totals.coveredFirst), "two of the four"]);
    expect(late[2].totals.atRisk).toBe(2);
    quotes("january-2027/county-arts-council-brief.html", [weeks, ...paths.map((p) => `<td>${day(p.installed, "short")}</td><td>${p.deferredWeeks ? p.deferredWeeks.toFixed(1) : "0"}</td><td>${fmtUsd(p.addedCost)}</td>`),
      late.map((g) => `<td>${g.totals.atRisk} of ${g.rows.length}</td>`).join(""), late.map((g) => `<td>${fmtUsd(g.totals.coveredFirst)}</td>`).join(""),
      late.map((g) => `<td>${g.daysToDeadline}</td>`).join(""), late.map((g) => `<td>${fmtUsd(g.totals.lost)}</td>`).join("")]);
  });
});
