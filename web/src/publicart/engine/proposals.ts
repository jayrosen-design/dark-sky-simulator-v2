// The six priorities in the Trust's discussion handout (Aug 31 2026) beside the 1989 code: what each one is (a change,
// a clarification of authority the code already has, or a new duty) and where this app shows it. Also one project run
// through both versions, for the "what would a $30 million building owe?" question. Not legal text; the handout itself
// says final language is for City staff and the City Attorney.
import type { Tab } from "../state";
import type { Seed } from "../types";
import { ledger, type PolicyParams, type ProjectAlloc } from "./ledger";

export type Kind = "change" | "new" | "clarifies";
export const KIND_LABEL: Record<Kind, string> = { change: "Changes a rule", new: "New duty", clarifies: "Clarifies existing authority" };

export interface Priority { n: number; title: string; kind: Kind; code1989: string; draft: string; sections: string; shown: string; tab?: Tab }

export const PRIORITIES: Priority[] = [
  { n: 1, title: "Funding cap", kind: "change", sections: "Sec. 5.5-3(c)",
    code1989: "At least 1% of the construction budget, never more than $100,000 from one project. No indexing.",
    draft: "Raises the cap to $300,000. From October 1, 2027 it is adjusted each year by CPI-U and rounded to the nearest $5,000.",
    shown: "Modeled: the cap and CPI controls below.", tab: "policy" },
  { n: 2, title: "Conservation reserve", kind: "new", sections: "Sec. 5.5-5(a)-(b)",
    code1989: "The City is responsible for maintenance, but no money is set aside for it.",
    draft: "15% of each unrestricted allocation goes to a Conservation Reserve that carries forward from year to year. Restricted money contributes only as its source allows.",
    shown: "Modeled: the reserve share below, and care against the reserve in the Conservation tab.", tab: "conservation" },
  { n: 3, title: "Pooling and off-site use", kind: "clarifies", sections: "Sec. 5.5-3(c)-(d)",
    code1989: "Already allowed: unused money is retained in the trust fund for other art, including at existing public buildings, and funds may be aggregated.",
    draft: "Says so more clearly, lets pooled money go to another City place under the Master Plan, and requires grant, bond and enterprise money to stay in separate accounts.",
    shown: "Modeled: pooled and restricted lines below. Both versions pool; only the draft separates restricted money.", tab: "policy" },
  { n: 4, title: "Contemporary media", kind: "clarifies", sections: "Sec. 5.5-1; 5.5-4(2)(h)",
    code1989: "\"Includes, but is not limited to\" a list of traditional forms, so new media are not excluded.",
    draft: "Adds \"contemporary and new-media art forms\". Artists of digital, interactive or kinetic works document components, expected maintenance, replacements and software dependencies.",
    shown: "Partly modeled: digital works have the highest yearly care cost in the Conservation tab. Software replacement and media rights are contract terms, not modeled.", tab: "conservation" },
  { n: 5, title: "Access, equity and transparency", kind: "new", sections: "Sec. 5.5-4(1)(e)-(f); 5.5-5(c)",
    code1989: "Selections reflect the city's diversity \"without deviation from a standard of excellence\". No siting criteria for visibility or distribution, and no public inventory.",
    draft: "The Trust should consider visibility, accessibility, geographic distribution and neighborhood context. The City should keep a current inventory with a public version online. Local-artist goals are left to the Master Plan, with no number set.",
    shown: "Modeled: residents within half a mile (Equity) and visibility (Place). The Collection tab is a hand-made stand-in for an official inventory.", tab: "equity" },
  { n: 6, title: "Collection lifecycle", kind: "new", sections: "Sec. 5.5-5; 5.5-5(d)",
    code1989: "The City owns the works, \"including copyrights\". No written process for moving, altering or removing one.",
    draft: "Copyright is set in the artist agreement. Permanent work should be altered, moved or removed only through a documented review that weighs condition, safety, artistic integrity, community context, cost and artist rights, with notice to the artist when reasonably practicable.",
    shown: "Not modeled: this is procedure, not money." },
];

export const STAFF_STUDY_ITEMS = ["How Chapter 5.5 applies to GRU and other enterprise money", "A voluntary private-development incentive in Chapter 30", "City-County coordination (shared registry, conservation or calls)"];

export interface OneProject { eligible: number; fy: number; restricted: boolean }

/** One project's allocation under the 1989 code and under the draft with the current settings. */
export function sideBySide(x: OneProject, P: PolicyParams, seed: Seed, cpi: [string, number][]): { old: ProjectAlloc; draft: ProjectAlloc } {
  const p = { id: "example", name: "Example project", fy: x.fy, budget_usd: x.eligible, category: "building_new", public_use: true, funding: x.restricted ? "grant" : "general",
    restricted: x.restricted, visibility: "high" as const };
  const run = (code: PolicyParams["code"]) => ledger([p], { ...P, code, horizon: 5, categories: ["building_new"] }, seed, cpi).projects[0];
  return { old: run("1989"), draft: run("draft") };
}
