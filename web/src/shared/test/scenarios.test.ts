// Saved scenarios (JAY-189): nothing saved is replaced or lost without being asked, and a damaged list doesn't stop the app.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import SavedScenarios from "../SavedScenarios";
import { addSaved, readSaved, writeSaved } from "../scenarios";

const storage = (start: Record<string, string> = {}, full = false) => {
  const kept = new Map(Object.entries(start));
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error("full"); kept.set(k, v); } });
};
afterEach(() => vi.unstubAllGlobals());

describe("saved scenarios", () => {
  it("never replace one with the same name", () => {
    const list = addSaved(addSaved(addSaved([], " Trust draft ", "a"), "Trust draft", "b"), "Trust draft", "c");
    expect(list).toEqual([{ name: "Trust draft", s: "a" }, { name: "Trust draft 2", s: "b" }, { name: "Trust draft 3", s: "c" }]);
    expect(addSaved(addSaved([], "", "a"), "  ", "b").map((x) => x.name)).toEqual(["Scenario 1", "Scenario 2"]);
  });
  it("come back after a reload, each app's own", () => {
    storage();
    expect(writeSaved("dark-sky", [{ name: "x", s: "1" }])).toBe(true);
    expect(readSaved("dark-sky")).toEqual([{ name: "x", s: "1" }]);
    expect(readSaved("public-art")).toEqual([]);
  });
  it("survive a damaged list, a full disk and a browser without storage", () => {
    storage({ "a.scenarios": "{not json", "b.scenarios": '{"name":"x"}', "c.scenarios": '[null, {"name":"x"}, {"name":"ok","s":"1"}]' }, true);
    expect([readSaved("a"), readSaved("b"), readSaved("c")]).toEqual([[], [], [{ name: "ok", s: "1" }]]);
    expect(writeSaved("a", [])).toBe(false);
    vi.stubGlobal("localStorage", undefined);
    expect(readSaved("a")).toEqual([]);
    expect(writeSaved("a", [])).toBe(false);
  });
  it("last until the page closes when the browser won't store them", () => {
    storage({}, true);
    expect(writeSaved("d", [{ name: "x", s: "1" }])).toBe(false);
    expect(readSaved("d")).toEqual([{ name: "x", s: "1" }]);      // another tab of the app reads the list again
    storage();
    expect(writeSaved("d", [])).toBe(true);
    expect(readSaved("d")).toEqual([]);
  });
  it("can still be removed when one of them can't be worked out", () => {
    storage({ "e.scenarios": '[{"name":"bad","s":"1"},{"name":"good","s":"2"}]' });
    const work = (s: string) => { if (s === "1") throw new Error("damaged"); return { figures: [{ label: "Cost", value: "$7" }], says: "fine", when: " (evening)" }; };
    const html = renderToString(createElement(SavedScenarios, { app: "e", data: null, encode: () => "", open: () => {}, href: () => "", now: [{ name: "Now set", figures: [{ label: "Cost", value: "$9" }] }], work }));
    expect(html).toContain("can&#x27;t be read any more");
    expect(html).toContain("Remove bad");
    expect(html).toContain("good (evening)");
    expect(html).toContain("$7");
  });
});
