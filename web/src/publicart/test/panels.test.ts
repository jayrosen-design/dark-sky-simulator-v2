// What the panels and the PDF brief say must follow the ordinance version chosen, not only the engine behind them.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fmtUsd } from "../../shared/ui";
import { defaultPolicy, ledger } from "../engine/ledger";
import type { Model } from "../model";
import { briefFigures } from "../panels/BriefPanel";
import PolicyPanel from "../panels/PolicyPanel";
import { usePaps } from "../state";
import { cpi, meta, project, seed } from "./fixtures";

const projects = [project("hall", 2027, 30e6), project("station", 2028, 12e6)];
const run = (code: "1989" | "draft") => ledger(projects, defaultPolicy(seed, code), seed, cpi);
const model = (code: "1989" | "draft") => ({
  led: run(code), led89: run("1989"), proposals: [], data: { cip: { projects }, cpi: { monthly: cpi }, meta },
  kpi: { capital: 1, capital89: 1, reserve: code === "draft" ? 7140 : 0, shortfall: 1, dvi: 1, visitorNew: [1, 1, 1], eastCoverage: 0.5, eastParity: 1 },
}) as unknown as Model;

describe("The brief and the Policy tab follow the version chosen", () => {
  it("the brief shows the draft's conservation reserve, and none under the 1989 code", () => {
    const reserve = (code: "1989" | "draft") => briefFigures(model(code), code).find((f) => f.label.startsWith("Conservation reserve"))!.value;
    expect(reserve("draft")).toBe(fmtUsd(7140));
    expect(reserve("1989")).toBe("no reserve");
  });

  it("with the 1989 code chosen, the Policy tab still says what the draft would give", () => {
    Object.assign(usePaps.getInitialState(), { policy: defaultPolicy(seed, "1989") });   // what a server render reads
    const text = renderToStaticMarkup(createElement(PolicyPanel, { m: model("1989") })), draft = fmtUsd(run("draft").totals.alloc);
    expect(draft).not.toBe(fmtUsd(run("1989").totals.alloc));
    expect(text).toContain(draft);
    expect(text).not.toContain("switch above");
  });
});
