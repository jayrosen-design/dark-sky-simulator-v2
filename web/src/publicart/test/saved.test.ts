// The comparison table works a saved scenario out on its own. It must give what the app shows once that scenario is open.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { encodeState } from "../../shared/share";
import { defaultPolicy } from "../engine/ledger";
import { DEMO_SITE } from "../engine/streatery";
import { scenarioKpis, useModel, type Model } from "../model";
import { encodeScenario, readScenario, usePaps, type Scenario } from "../state";
import { seed } from "./fixtures";

const app = usePaps.getState;
const shown = () => {
  let m: Model | null = null;
  Object.assign(usePaps.getInitialState(), app());   // what a server render reads
  renderToStaticMarkup(createElement(() => { m = useModel(); return null; }));
  return (m as unknown as Model).kpi;
};

beforeAll(async () => {
  vi.stubGlobal("fetch", async (name: string) => new Response(readFileSync(new URL(`../../../public/public-art/${name}`, import.meta.url))));
  await app().load();
  vi.unstubAllGlobals();
}, 60_000);

describe("saved scenarios", { timeout: 60_000 }, () => {
  it.each<[string, () => void]>([
    ["the draft with a work and other settings", () => {
      app().setPolicy({ capDraft: 450000, surtaxRestricted: false }); app().setShowPlanned(false); app().addProposal(DEMO_SITE.lon, DEMO_SITE.lat); app().setEcon({ incrementalShare: 0.2 });
    }],
    ["the 1989 code", () => app().setPolicy({ ...defaultPolicy(seed, "1989") })],
  ])("%s: the table gives the app's own figures, and opening it brings everything back", (_, change) => {
    app().resetScenario(); change();
    const { dvi: _d, dviProposed: _p, ...now } = shown(), saved = encodeScenario();
    app().resetScenario();
    expect(shown()).not.toMatchObject(now);
    const s = readScenario(saved, seed)!;
    expect(scenarioKpis(app().data!, s)).toEqual(now);
    app().openScenario(s);
    expect(encodeScenario()).toBe(saved);
    expect(shown()).toMatchObject(now);
  });
  it("an older link without some settings gets their defaults, and nonsense gets nothing", () => {
    const s = readScenario(encodeState({ policy: { code: "1989" } }), seed) as Scenario;
    expect(s.policy).toEqual({ ...defaultPolicy(seed), code: "1989" });
    expect([s.proposals, s.showPlanned, s.localTarget]).toEqual([[], true, seed.policy.local_artist_target.value]);
    expect(readScenario("%%%", seed)).toBeNull();
  });
});
