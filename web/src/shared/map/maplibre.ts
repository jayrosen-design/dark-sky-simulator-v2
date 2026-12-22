// Shared mapping core for the apps (Dark Sky, WildSight, Public Art): one MapLibre setup (worker, CSS),
// the dark OpenFreeMap basemap, and helpers for meter-sized map symbols.
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

maplibregl.setWorkerUrl(workerUrl);
export { maplibregl };

export const BASEMAP_STYLE = "https://tiles.openfreemap.org/styles/dark";

/** The apps add their own layers when the outside basemap's style arrives ("style.load"; "load" would also wait for every
 *  tile, and a slow tile server would leave the whole map empty). If the style can't be fetched, or hasn't arrived after
 *  `ms`, switch to a plain dark background so those layers still show. */
export function plainMapIfBasemapFails(map: maplibregl.Map, ms = 15000) {
  let done = false;
  const plain = () => { if (done) return; done = true; map.setStyle({ version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#0b0f1a" } }] }, { diff: false }); };
  const timer = setTimeout(plain, ms);
  map.on("error", () => { if (!map.getStyle()) plain(); });
  map.once("style.load", () => { done = true; clearTimeout(timer); });
  map.once("remove", () => { done = true; clearTimeout(timer); });
}

/** Circle radius in pixels for a radius in meters (feature property `prop`) at any zoom (MapLibre 512-px tiles). */
export function metersToPx(prop: string, latDeg = 29.5) {
  const k = 78271.517 * Math.cos((latDeg * Math.PI) / 180);
  return ["interpolate", ["exponential", 2], ["zoom"], 0, ["/", ["get", prop], k], 24, ["/", ["*", ["get", prop], 2 ** 24], k]];
}
