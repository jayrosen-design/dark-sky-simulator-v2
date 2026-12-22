// A shared link names the data it was made with, so an old one can say that its numbers may have changed.
import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeState } from "../shared/share";
import { DEFAULT_PARAMS } from "../engine/scenario";

const open = async (hash: string) => {
  vi.resetModules();
  vi.stubGlobal("location", { hash, href: `https://example.org/dark-sky/${hash}` });
  return { ...await import("../state/store"), ...await import("../shared/share") };
};
afterEach(() => vi.unstubAllGlobals());

describe("shared links", { timeout: 30_000 }, () => {   // each case loads the store afresh, slow on a busy machine
  const s = encodeState(DEFAULT_PARAMS);
  it("carry the build date of the data", async () => {
    const store = await open("");
    store.setDataBuilt("2026-12-22");
    const link = new URL(store.shareUrl(DEFAULT_PARAMS, undefined, "levy"));
    expect(Object.fromEntries(new URLSearchParams(link.hash.slice(1)))).toEqual({ s, t: "levy", b: "2026-12-22" });
    const { linkNotice } = await open(link.hash);
    expect(linkNotice("2026-12-22")).toBeNull();
    expect(linkNotice("2027-01-05")).toMatch(/made with the 2026-12-22 data.*now uses the 2027-01-05 data/);
  });
  it("say so when they carry no date or are cut short, and nothing when they carry no scenario", async () => {
    expect((await open(`#s=${s}`)).linkNotice("2026-12-22")).toMatch(/doesn't say which data/);      // made before links carried a date
    expect((await open(`#s=${s.slice(0, 41)}&b=2026-12-22`)).linkNotice("2026-12-22")).toMatch(/damaged/);
    expect((await open("#t=uf")).linkNotice("2026-12-22")).toBeNull();
    expect((await open("")).linkNotice("2026-12-22")).toBeNull();
  });
});
