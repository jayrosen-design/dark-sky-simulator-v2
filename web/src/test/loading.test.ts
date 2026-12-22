// What happens when a download fails or is overtaken.
import { afterEach, expect, it, vi } from "vitest";
import { loadStars } from "../shared/stars";
import { useStargaze } from "../state/stargaze";

afterEach(() => { vi.unstubAllGlobals(); });

it("simulated weather chosen while the live forecast is loading stays simulated", async () => {
  let fail = (_: Error) => {};
  vi.stubGlobal("fetch", () => new Promise((_, reject) => { fail = reject; }));
  const s = useStargaze.getState(), first = s.loadGrid();
  s.setSource("sim");
  fail(new Error("offline"));
  await first;
  const now = useStargaze.getState();
  expect([now.source, now.gridError, now.gridLoading]).toEqual(["sim", null, false]);
  expect(now.grid!.source).toBe("sim");
});

it("simulated weather doesn't wait for a live forecast that never answers", () => {
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  useStargaze.setState({ source: "live", grid: null });
  void useStargaze.getState().loadGrid();
  expect(useStargaze.getState().gridLoading).toBe(true);
  useStargaze.getState().setSource("sim");
  const now = useStargaze.getState();
  expect([now.grid?.source, now.gridLoading]).toEqual(["sim", false]);
});

it("a missing star file is an error, not false stars, and the next try starts over", async () => {
  vi.stubGlobal("fetch", async () => new Response("x".repeat(120), { status: 404 }));
  await expect(loadStars()).rejects.toThrow("404");
  vi.stubGlobal("fetch", async () => new Response(new Uint8Array(12)));
  expect(await loadStars()).toHaveLength(2);
});
