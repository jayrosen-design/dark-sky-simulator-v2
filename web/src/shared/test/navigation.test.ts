// The wheel handler replaces MapLibre's own, so it has to tell the map's listeners, as MapLibre's does, that a hand moved the map.
import type { Map as MlMap } from "maplibre-gl";
import { expect, it } from "vitest";
import { enableTrackpadNav } from "../map/navigation";

it("a wheel or trackpad move carries the event that caused it", () => {
  let wheel = (_: unknown) => {};
  const told: unknown[] = [], tell = (_: unknown, a: unknown, b?: unknown) => { told.push(b ?? a); };
  const box = { getBoundingClientRect: () => ({ left: 0, top: 0 }), addEventListener: (_: string, f: typeof wheel) => { wheel = f; }, removeEventListener: () => {} };
  enableTrackpadNav({ getCanvasContainer: () => box, unproject: () => [0, 0], getZoom: () => 10, getBearing: () => 0, getPitch: () => 0,
    scrollZoom: { disable: () => {}, enable: () => {} }, easeTo: (o: unknown, by: unknown) => tell(o, by), panBy: (o: unknown, how: unknown, by: unknown) => tell(o, how, by) } as unknown as MlMap);
  const base = { preventDefault: () => {}, clientX: 5, clientY: 5, deltaMode: 0 };
  const moves = [{ ...base, deltaX: 0, deltaY: 100 }, { ...base, deltaX: 3, deltaY: 4, shiftKey: true }, { ...base, deltaX: 3, deltaY: 4 }];
  moves.forEach((m) => wheel(m));
  expect(told).toEqual(moves.map((originalEvent) => ({ originalEvent })));
});
