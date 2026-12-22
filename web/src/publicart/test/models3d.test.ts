// 3D works: which models are held for a view, what happens when one loads late or fails, that every model is freed,
// and the light table behind the time slider.
import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { lightAt } from "../map/light";
import { MODEL_ZOOM, ModelStore, modelsWanted } from "../map/models";

const A = "models/a.glb", B = "models/b.glb", none = () => false;
const settle = () => new Promise((r) => { setTimeout(r); });

/** A store whose loads are finished by hand, with a record of what was freed. */
function store() {
  const asked: { url: string; ok: (v: string) => void; fail: (e: Error) => void }[] = [], freed: string[] = [];
  const ready = vi.fn();
  const s = new ModelStore<string>((url) => new Promise((ok, fail) => { asked.push({ url, ok, fail }); }), (v) => { freed.push(v); }, ready);
  return { s, asked, freed, ready };
}

describe("which models to hold", () => {
  const near = [{ url: A, dist: 100 }, { url: B, dist: 5000 }];
  it("holds only models near the view, and none below the zoom where they would show", () => {
    expect([...modelsWanted(MODEL_ZOOM, near, none)]).toEqual([A]);
    expect(modelsWanted(MODEL_ZOOM - 0.1, near, () => true).size).toBe(0);
  });
  it("asks once for a file two works share", () => {
    expect(modelsWanted(17, [{ url: A, dist: 10 }, { url: A, dist: 20 }], none).size).toBe(1);
  });
  it("keeps a held model a little farther out than it loads one, so small moves do not reload it", () => {
    const edge = [{ url: A, dist: 750 }];
    expect(modelsWanted(17, edge, none).size).toBe(0);
    expect(modelsWanted(17, edge, () => true).size).toBe(1);
  });
});

describe("the model store", () => {
  it("loads each file once and says when it is ready", async () => {
    const { s, asked, ready } = store();
    s.want(new Set([A])); s.want(new Set([A]));
    expect(asked.length).toBe(1);
    expect(s.get(A)).toBeUndefined();                     // still loading: the procedural mesh stays
    asked[0].ok("model A"); await settle();
    expect(s.get(A)).toBe("model A");
    expect(ready).toHaveBeenCalledOnce();
  });
  it("falls back when a file fails, and tries again only after the view has left and come back", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { s, asked, ready, freed } = store();
    s.want(new Set([A])); asked[0].fail(new Error("404")); await settle();
    expect(s.get(A)).toBeUndefined();
    expect(ready).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    s.want(new Set([A])); expect(asked.length).toBe(1);
    s.want(new Set()); s.want(new Set([A])); expect(asked.length).toBe(2);
    expect(freed).toEqual([]);
    warn.mockRestore();
  });
  it("frees a model when the view moves on, once, and leaves the others", async () => {
    const { s, asked, freed } = store();
    s.want(new Set([A, B])); asked[0].ok("model A"); asked[1].ok("model B"); await settle();
    s.want(new Set([B])); s.want(new Set([B]));
    expect(freed).toEqual(["model A"]);
    expect(s.get(B)).toBe("model B");
    s.want(new Set());
    expect(freed).toEqual(["model A", "model B"]);
  });
  it("frees a model that arrives after the view has moved on, even if it was asked for again", async () => {
    const { s, asked, freed, ready } = store();
    s.want(new Set([A])); s.want(new Set()); s.want(new Set([A]));
    asked[0].ok("first"); await settle();
    expect(freed).toEqual(["first"]);
    expect(ready).not.toHaveBeenCalled();
    asked[1].ok("second"); await settle();
    expect(s.get(A)).toBe("second");
  });
});

describe("light by Sun altitude", () => {
  it("has full Sun by day, lamps only from sunset, and never total darkness", () => {
    expect(lightAt(60).lamps).toBe(0);
    expect(lightAt(60).sun).toBeGreaterThan(lightAt(5).sun);
    expect(lightAt(-0.83).sun).toBe(0);
    expect(lightAt(-20)).toEqual(lightAt(-12));
    expect(lightAt(-20).lamps).toBe(1);
    expect(lightAt(-20).sky).toBeGreaterThan(0);
  });
  it("is warmest near the horizon and changes smoothly", () => {
    const warmth = (alt: number) => lightAt(alt).sunColor[0] - lightAt(alt).sunColor[2];
    expect(warmth(4)).toBeGreaterThan(warmth(40));
    for (let alt = -14; alt < 90; alt += 0.25) expect(Math.abs(lightAt(alt + 0.25).sun - lightAt(alt).sun)).toBeLessThan(0.25);
  });
});

describe("the registry's models", () => {
  const registry = readFileSync(new URL("../../../../publicart/registry.yaml", import.meta.url), "utf-8");
  const files = [...registry.matchAll(/^ {4}model_url: "(.+)"/gm)].map((m) => m[1]);
  it("exist for at least three works, each under 150 KB", () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const f of files) {
      const path = new URL(`../../../public/public-art/${f}`, import.meta.url);
      expect(existsSync(path), f).toBe(true);
      expect(statSync(path).size, f).toBeLessThan(150 * 1024);
      expect(readFileSync(path).subarray(0, 4).toString(), f).toBe("glTF");
    }
  });
});
