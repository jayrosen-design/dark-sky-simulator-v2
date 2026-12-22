// Public Art map on the shared dark basemap: artworks as provenance-coloured markers (by condition on the
// Conservation tab), proposals placed by clicking, a visibility heatmap (Place), moving people and vehicles and the
// City's counters (Activity), income shading, half-mile rings and suggested places (Equity), 500 ft rings
// (Economics). In 3D: extruded buildings (shared terrain3d, flat ground) and the Three.js art layer lit by the Sun
// for the chosen date and time, with murals snapped onto the facade of the building they are painted on.
import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, MapLayerMouseEvent, MapMouseEvent } from "maplibre-gl";
import type { Feature, FeatureCollection, Point } from "geojson";
import { BASEMAP_STYLE, maplibregl, metersToPx, plainMapIfBasemapFails } from "../shared/map/maplibre";
import { enableTrackpadNav } from "../shared/map/navigation";
import { ramp, setImage, smoothImage } from "../shared/map/raster";
import { add3DLayers, set3D } from "../shared/map/terrain3d";
import CameraPad from "../shared/map/CameraPad";
import { skyState } from "../shared/sky";
import { Crowd } from "./agents";
import type { ArtLayer, PlacedArt } from "./map/ArtLayer";
import { type Block, clearBearing } from "./map/sight";
import { addGrantLayers, setGrantData, showGrantLayers } from "./map/grantLayers";
import { allItems, CALL_COLOR, filterCalls, filterItems, SOURCE_COLOR } from "./engine/grants";
import { todayIso, useFunding } from "./funding";
import { addCatalogLayers, CATALOG_COLOR, setCatalogData, showCatalogLayers } from "./map/catalogLayers";
import { allWorks, filterWorks } from "./engine/catalog";
import { useCatalog } from "./catalog";
import { addFacilityLayers, setFacilityData, showFacilityLayers } from "./map/facilityLayers";
import { allFacilities, CLASS_COLOR, CLASS_LABEL, filterFacilities, onLand, type FacClass } from "./engine/facilities";
import { useBuildings } from "./buildings";
import { ACCENT, GNV_BOUNDS, GNV_CENTER, PROVENANCE_COLOR } from "./constants";
import { contextOf, type Model } from "./model";
import type { Suggestion } from "./engine/equity";
import { cellIndex, isOutdoor } from "./engine/impressions";
import { crossed, crowdDots, DEMO_SITE, viewOf } from "./engine/streatery";
import { timeMs, usePaps } from "./state";
import type { Artwork, Cells } from "./types";
import KpiHud from "./KpiHud";
import TimeBar from "./TimeBar";

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const MURAL_COLORS = ["#d0485a", "#3a7bd5", "#e8962c", "#5fd6c4", "#b07cff", "#8fe38f"];

const HEAT = [[20, 30, 70], [70, 60, 160], [183, 156, 255], [255, 220, 150], [255, 255, 240]], HEAT_FROM = 0.2;   // hidden below
const heatRamp = ramp(0, 1, (t) => {
  if (t < HEAT_FROM) return [0, 0, 0, 0];
  const u = Math.min(0.999, (t - HEAT_FROM) / (1 - HEAT_FROM)) * (HEAT.length - 1), k = Math.floor(u);
  const [r, g, b] = HEAT[k].map((v, j) => v + (HEAT[k + 1][j] - v) * (u - k));
  return [r, g, b, 70 + (150 * u) / (HEAT.length - 1)];
});

/** Where a medium sculpture would be seen most, on a log scale from 0 to the best cell. */
function heatImage({ grid, cols: C }: Cells) {
  const v = Float32Array.from(C.veh_ref, (x, i) => Math.log1p(x + C.ped_ref[i])), max = v.reduce((a, b) => Math.max(a, b));
  return smoothImage(v.map((x) => x / max), grid, heatRamp);
}

const conditionColor = (c: number) => (c >= 80 ? "#8fe38f" : c >= 70 ? "#e3c34a" : c >= 60 ? "#f08a3c" : "#e0453a");

/** The buildings in the loaded basemap tiles, as the 3D layer draws them. */
function footprints(map: maplibregl.Map): Block[] {
  try {
    return map.querySourceFeatures("openmaptiles", { sourceLayer: "building" }).filter((f) => !f.properties.hide_3d).flatMap(({ geometry: g, properties: p }) =>
      (g.type === "Polygon" ? [g.coordinates[0]] : g.type === "MultiPolygon" ? g.coordinates.map((x) => x[0]) : []).map((ring) => ({ ring, height: Number(p.render_height ?? 6) })));
  } catch { return []; }
}

/** Where a work stands in 3D, and which way it faces. */
interface Stand { lon: number; lat: number; bearing: number }

/** Put a mural on the nearest building wall (within 30 m), facing out of the building; an address geocode lands on the
 *  street centreline, not on the wall. A bearing from the registry is kept. A registry work whose coordinates fall inside
 *  a building (a place search gives its middle) also moves out to the nearest wall, the one it is known to face if the
 *  registry says; a proposal stays where it was put. Null if there is nothing to move it to. */
function snapToFacade(blocks: Block[], a: Artwork): Stand | null {
  const known = a.bearing_estimated === false ? [Math.sin((a.bearing * Math.PI) / 180), Math.cos((a.bearing * Math.PI) / 180)] : null;
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180), ky = 111320;
  let best: { d: number; px: number; py: number; nx: number; ny: number } | null = null;
  for (const { ring: r } of blocks) {
    if (Math.abs(r[0][0] - a.lon) > 0.003 || Math.abs(r[0][1] - a.lat) > 0.003) continue;   // about 300 m: too far to matter
    const pts = r.map(([lon, lat]): [number, number] => [(lon - a.lon) * kx, (lat - a.lat) * ky]);
    const inside = a.status !== "proposed" && pts.reduce((v, [x, y], i) => { const [u, w] = pts[(i || pts.length) - 1]; return (y > 0) !== (w > 0) && x - (y * (u - x)) / (w - y) > 0 ? !v : v; }, false);
    if (!inside && (a.type !== "mural" || !pts.some(([x, y]) => Math.abs(x) < 60 && Math.abs(y) < 60))) continue;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const edge = inside ? 3 / Math.sqrt(L2) : 0;                     // a work moved out also stays 3 m clear of the corners
      if (L2 < 4 || edge > 0.5) continue;                              // skip slivers under 2 m
      const t = Math.max(edge, Math.min(1 - edge, -(ax * (bx - ax) + ay * (by - ay)) / L2));
      const px = ax + t * (bx - ax), py = ay + t * (by - ay), d = Math.hypot(px, py);
      let nx = -(by - ay), ny = bx - ax; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
      if ((px - cx) * nx + (py - cy) * ny < 0) { nx = -nx; ny = -ny; }   // outward normal
      if (inside && known && nx * known[0] + ny * known[1] < 0.7) continue;
      if ((inside || d <= 30) && (!best || d < best.d)) best = { d, px, py, nx, ny };
    }
  }
  if (!best) return null;
  const out = a.type === "mural" || a.type === "wall" ? 0.4 : 3;           // on the wall, or standing clear of it
  const bearing = known ? a.bearing : ((Math.atan2(best.nx, best.ny) * 180) / Math.PI + 360) % 360;
  return { lon: a.lon + (best.px + best.nx * out) / kx, lat: a.lat + (best.py + best.ny * out) / ky, bearing };
}

export default function MapView({ m, agents, suggestions }: { m: Model | null; agents: boolean; suggestions: Suggestion[] }) {
  const { show3D, setShow3D, tab, selected, fly, placing } = usePaps();
  const minutes = usePaps((s) => s.minutes);
  const time = usePaps(timeMs);
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const artRef = useRef<ArtLayer | null>(null);
  const [ready, setReady] = useState(false);
  const [artReady, setArtReady] = useState(false);
  const [snapTick, setSnapTick] = useState(0);
  // Where each outdoor work stands in 3D. Walls are known only while their map tiles are loaded, so a place found once is kept.
  const found = useRef(new Map<string, Stand>());
  const stands = useMemo(() => {
    const map = mapRef.current;
    if (!ready || !map || !m || !show3D) return null;
    const blocks = footprints(map);
    return new Map(m.arts.filter(isOutdoor).map((a) => {
      const key = [a.id, a.lon, a.lat, a.type, a.bearing].join(), at = snapToFacade(blocks, a);
      if (at) found.current.set(key, at);
      return [a.id, at ?? found.current.get(key) ?? { lon: a.lon, lat: a.lat, bearing: a.bearing }];
    }));
  }, [ready, m?.arts, show3D, snapTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const standsKey = stands && [...stands.values()].map((p) => `${p.lon.toFixed(6)} ${p.lat.toFixed(6)}`).join();

  useEffect(() => {
    setReady(false);
    setArtReady(false);
    const map = new maplibregl.Map({ container: ref.current!, style: BASEMAP_STYLE, bounds: GNV_BOUNDS, fitBoundsOptions: { padding: 10 },
      attributionControl: { compact: true }, maxPitch: 75, canvasContextAttributes: { antialias: true } });
    plainMapIfBasemapFails(map);
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    const offNav = enableTrackpadNav(map, 75);
    map.once("style.load", () => {
      const firstSymbol = map.getStyle().layers.find((l: { type: string }) => l.type === "symbol")?.id;
      add3DLayers(map, firstSymbol);
      const add = (id: string) => map.addSource(id, { type: "geojson", data: EMPTY });
      add("equity");
      map.addLayer({ id: "equity-fill", type: "fill", source: "equity", layout: { visibility: "none" },
        paint: { "fill-color": ["case", ["==", ["get", "mhi"], null], "#2a3a60", ["interpolate", ["linear"], ["get", "mhi"], 15000, "#7a2e5c", 45000, "#3a3a7a", 90000, "#1a3a4a"]],
          "fill-opacity": 0.45 } }, firstSymbol);
      map.addLayer({ id: "equity-low", type: "line", source: "equity", layout: { visibility: "none" }, filter: ["==", ["get", "low_income"], true],
        paint: { "line-color": "#f08ab8", "line-width": 1, "line-opacity": 0.7 } }, firstSymbol);
      add("areas");
      map.addLayer({ id: "areas-line", type: "line", source: "areas", paint: {
        "line-color": ["match", ["get", "kind"], "city", "#d9d2bd", "east", "#f6b44b", "gcra", "#5fd6c4", "#5fd6c4"],
        "line-opacity": ["match", ["get", "kind"], "city", 0.35, "priority", 0.35, 0.8], "line-width": ["match", ["get", "kind"], "priority", 0.8, 1.4],
        "line-dasharray": ["match", ["get", "kind"], "gcra", ["literal", [3, 2]], ["literal", [1, 0]]] } }, firstSymbol);
      add("rings");
      map.addLayer({ id: "rings", type: "circle", source: "rings", layout: { visibility: "none" }, paint: { "circle-radius": metersToPx("r") as never,
        "circle-color": "rgba(183,156,255,0.04)", "circle-stroke-color": ["get", "color"], "circle-stroke-width": 1, "circle-stroke-opacity": 0.5, "circle-pitch-alignment": "map" } });
      add("counters");
      map.addLayer({ id: "counters", type: "circle", source: "counters", layout: { visibility: "none" },
        paint: { "circle-radius": 6, "circle-color": "#05070d", "circle-stroke-color": "#5fd6c4", "circle-stroke-width": 2 } });
      map.addLayer({ id: "counters-label", type: "symbol", source: "counters", layout: { visibility: "none", "text-field": ["concat", ["to-string", ["get", "daily"]], "/day"],
        "text-size": 10, "text-offset": [0, 1.2], "text-font": ["Noto Sans Regular"] }, paint: { "text-color": "#5fd6c4", "text-halo-color": "#05070d", "text-halo-width": 1.2 } });
      add("crowd");
      map.addLayer({ id: "crowd", type: "circle", source: "crowd", layout: { visibility: "none" }, paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 1.2, 17, 3.2], "circle-color": ["case", ["==", ["get", "k"], 0], "#f6b44b", "#5fd6c4"],
        "circle-opacity": ["case", ["get", "seen"], 1, 0.55], "circle-stroke-color": "#ffffff", "circle-stroke-width": ["case", ["get", "seen"], 1, 0] } });
      add("saturday");
      map.addLayer({ id: "saturday", type: "circle", source: "saturday", paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 16, 1, 20, 6],
        "circle-color": "#5fd6c4", "circle-opacity": 0.85, "circle-pitch-alignment": "map" } });
      add("sugs");
      map.addLayer({ id: "sugs", type: "circle", source: "sugs", layout: { visibility: "none" }, paint: { "circle-radius": 9, "circle-color": "rgba(183,156,255,0.25)",
        "circle-stroke-color": ACCENT, "circle-stroke-width": 1.5 } });
      map.addLayer({ id: "sugs-label", type: "symbol", source: "sugs", layout: { visibility: "none", "text-field": ["get", "n"], "text-size": 11, "text-font": ["Noto Sans Regular"] },
        paint: { "text-color": "#ffffff" } });
      addGrantLayers(map, (kind, id) => {
        const f = useFunding.getState();
        if (kind === "county") { const it = allItems(f.pkg!).find((x) => x.place === id); if (it) f.fly(it.lon, it.lat, 8); return; }
        f.set({ sel: { kind, id } });
      });
      addCatalogLayers(map, (id) => useCatalog.getState().set({ sel: id }));
      addFacilityLayers(map, firstSymbol, (id) => { const s = usePaps.getState(); if (s.tab !== "buildings") s.setTab("buildings"); useBuildings.getState().set({ sel: id }); });
      add("art");
      map.addLayer({ id: "art-halo", type: "circle", source: "art",
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 16, 14], "circle-color": ["get", "color"], "circle-opacity": 0.18, "circle-blur": 0.6 } });
      map.addLayer({ id: "art", type: "circle", source: "art",
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, ["case", ["get", "proposed"], 5, ["get", "indoor"], 2.2, 3.5], 16, ["case", ["get", "proposed"], 9, ["get", "indoor"], 4.5, 7]],
          "circle-color": ["case", ["get", "planned"], "#05070d", ["get", "color"]], "circle-opacity": ["case", ["get", "indoor"], 0.6, 1], "circle-stroke-color": ["case", ["get", "sel"], "#ffffff", ["get", "planned"], ["get", "color"], "#05070d"],
          "circle-stroke-width": ["case", ["get", "sel"], 2.5, ["get", "planned"], 2, 1.2] } });
      map.on("click", "art", (ev: MapLayerMouseEvent) => {
        if (usePaps.getState().placing) return;
        const id = ev.features?.[0]?.properties?.id;
        if (id) usePaps.getState().select(String(id));
      });
      map.on("mouseenter", "art", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "art", () => { map.getCanvas().style.cursor = usePaps.getState().placing ? "crosshair" : ""; });
      map.on("click", (ev: MapMouseEvent) => { const s = usePaps.getState(); if (s.placing) s.addProposal(ev.lngLat.lng, ev.lngLat.lat); });
      map.on("idle", () => setSnapTick((n) => n + 1));
      mapRef.current = map;
      if (import.meta.env.DEV) Object.assign(window, { __paps: { map, get art() { return artRef.current; } } });   // dev builds only: handle for automated checks
      setReady(true);
    });
    return () => { offNav(); mapRef.current = null; artRef.current = null; map.remove(); };
  }, []);

  // Static layers once the data has loaded.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !m) return;
    (map.getSource("areas") as GeoJSONSource).setData(m.data.areas);
    (map.getSource("equity") as GeoJSONSource).setData(m.data.equity);
    (map.getSource("counters") as GeoJSONSource).setData(m.data.counters);
    if (!map.getSource("heat")) {
      const g = m.data.cells.grid, east = g.west + (g.nx * g.res_m) / g.kx, north = g.south + (g.ny * g.res_m) / g.ky;
      const at: Parameters<typeof setImage>[3] = [[g.west, north], [east, north], [east, g.south], [g.west, g.south]];
      map.addSource("heat", { type: "image", coordinates: at });
      setImage(map, "heat", heatImage(m.data.cells), at);
      map.addLayer({ id: "heat", type: "raster", source: "heat", layout: { visibility: "none" }, paint: { "raster-opacity": 0.8, "raster-resampling": "linear" } }, "areas-line");
    }
  }, [ready, m?.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // Artwork markers and 3D meshes.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !m) return;
    const cond = new Map(m.cons.conds.map((c) => [c.id, c.path[c.path.length - 1] ?? 100]));
    const color = (a: Artwork) => (tab === "conservation" ? (cond.has(a.id) ? conditionColor(cond.get(a.id)!) : "#3a3f4a") : PROVENANCE_COLOR[a.provenance] ?? "#d9d2bd");
    (map.getSource("art") as GeoJSONSource).setData({ type: "FeatureCollection", features: m.arts.map((a): Feature<Point> => ({ type: "Feature",
      properties: { id: a.id, color: color(a), planned: a.status === "planned", proposed: a.status === "proposed", indoor: !isOutdoor(a), sel: a.id === selected },
      geometry: { type: "Point", coordinates: [stands?.get(a.id)?.lon ?? a.lon, stands?.get(a.id)?.lat ?? a.lat] } })) });
    const ringFor = (a: Artwork, r: number, c: string): Feature<Point> => ({ type: "Feature", properties: { r, color: c }, geometry: { type: "Point", coordinates: [a.lon, a.lat] } });
    const rings = tab === "equity" ? m.arts.map((a) => ringFor(a, m.data.meta.seed.equity.walk_radius_m.value, a.status === "proposed" ? ACCENT : "#d9d2bd"))
      : tab === "economics" ? m.proposals.map((a) => ringFor(a, 152.4, ACCENT))
      : tab === "place" || tab === "activity" ? m.arts.filter((a) => a.id === selected).map((a) => ringFor(a, m.imp.get(a.id)?.radius ?? 60, ACCENT)) : [];
    (map.getSource("rings") as GeoJSONSource).setData({ type: "FeatureCollection", features: rings });
  }, [ready, m, tab, selected, standsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The Three.js layer is downloaded the first time 3D is switched on.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !show3D || artRef.current) return;
    import("./map/ArtLayer").then(({ ArtLayer: Layer }) => {
      if (mapRef.current !== map || artRef.current) return;                // the map was closed, or 3D was pressed twice
      const art = new Layer();
      art.visible = usePaps.getState().show3D;
      map.addLayer(art);
      artRef.current = art;
      setArtReady(true);
    }).catch((e) => console.warn("The 3D works did not load; switch 3D off and on to try again.", e));
  }, [ready, show3D]);

  useEffect(() => {
    const map = mapRef.current, art = artRef.current;
    if (!artReady || !map || !art || !m || !stands) return;
    const placed: PlacedArt[] = m.arts.filter(isOutdoor).map((a, i) => {
      const { lon, lat, bearing } = stands.get(a.id)!;
      return { id: a.id, lon, lat, type: a.type, material: (a.material as PlacedArt["material"]) ?? "steel", height: a.height, width: a.width, bearing,
        color: a.type === "mural" ? MURAL_COLORS[i % MURAL_COLORS.length] : a.provenance === "proposed" ? ACCENT : PROVENANCE_COLOR[a.provenance] ?? "#d9d2bd",
        lit: a.lit, proposed: a.status === "proposed", model_url: a.model_url };
    });
    const key = JSON.stringify(placed.map((p) => [p.id, p.lon.toFixed(6), p.lat.toFixed(6), p.type, p.height, p.width, p.lit, p.bearing]));
    if ((art as unknown as { _key?: string })._key !== key) { (art as unknown as { _key?: string })._key = key; art.setArtworks(placed); }
  }, [artReady, m?.arts, stands]); // eslint-disable-line react-hooks/exhaustive-deps

  // In 3D, once the buildings around a chosen work are in, turn the camera to where the work isn't hidden behind one.
  // Not after 15 seconds: with walkers moving, the map may settle only once the person has gone on to something else.
  const aim = useRef<{ id: string; until: number } | null>(null);
  const aimAt = (id: string) => { aim.current = { id, until: performance.now() + 15000 }; };
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const stop = (ev: { originalEvent?: unknown }) => { if (ev.originalEvent) aim.current = null; };   // a hand on the map wins
    map.on("movestart", stop);
    return () => { map.off("movestart", stop); };
  }, [ready]);
  useEffect(() => {
    const map = mapRef.current, a = m?.arts.find((x) => x.id === aim.current?.id), at = a && stands?.get(a.id);
    if (!map || !a || !at || map.isMoving() || map.getZoom() < 18) return;
    const late = performance.now() > aim.current!.until;
    aim.current = null;
    if (late) return;
    const flat = a.type === "mural" || a.type === "wall" || a.type === "fence";
    const pitch = 62, bearing = clearBearing({ ...at, height: a.height, front: flat ? at.bearing : undefined }, footprints(map), pitch, map.getBearing());
    map.easeTo({ center: [at.lon, at.lat], bearing, pitch, duration: 900 });
  }, [stands]); // eslint-disable-line react-hooks/exhaustive-deps

  // Layer visibility by tab.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const vis = (id: string, on: boolean) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    vis("heat", tab === "place");
    vis("equity-fill", tab === "equity"); vis("equity-low", tab === "equity");
    vis("rings", ["equity", "economics", "place", "activity"].includes(tab));
    vis("counters", tab === "activity"); vis("counters-label", tab === "activity");
    vis("crowd", tab === "activity" && agents);
    vis("sugs", tab === "equity"); vis("sugs-label", tab === "equity");
    map.getCanvas().style.cursor = placing ? "crosshair" : "";
  }, [ready, tab, agents, placing, m?.data]); // eslint-disable-line react-hooks/exhaustive-deps -- the heatmap layer is added once the data arrives

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("sugs") as GeoJSONSource).setData({ type: "FeatureCollection", features: suggestions.map((s, i) => ({ type: "Feature",
      properties: { n: String(i + 1) }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } })) });
  }, [ready, suggestions]);

  // 3D on/off and Sun lighting.
  useEffect(() => {
    const map = mapRef.current, art = artRef.current;
    if (!ready || !map) return;
    set3D(map, show3D, 1, false);
    if (art) art.visible = show3D;
    // In 3D the markers become thin rings lying on the ground around each work, so they don't hide it.
    map.setLayoutProperty("art-halo", "visibility", show3D ? "none" : "visible");
    map.setPaintProperty("art", "circle-pitch-alignment", show3D ? "map" : "viewport");
    map.setPaintProperty("art", "circle-opacity", show3D ? 0 : ["case", ["get", "indoor"], 0.6, 1]);
    map.setPaintProperty("art", "circle-stroke-color", show3D ? ["get", "color"] : ["case", ["get", "sel"], "#ffffff", ["get", "planned"], ["get", "color"], "#05070d"]);
    map.setPaintProperty("art", "circle-radius", show3D ? ["interpolate", ["exponential", 2], ["zoom"], 15, ["case", ["get", "indoor"], 2, 4], 21, ["case", ["get", "indoor"], 30, 120]]
      : ["interpolate", ["linear"], ["zoom"], 10, ["case", ["get", "proposed"], 5, ["get", "indoor"], 2.2, 3.5], 16, ["case", ["get", "proposed"], 9, ["get", "indoor"], 4.5, 7]]);
    const a = m?.arts.find((x) => x.id === selected);
    if (show3D && a) aimAt(a.id);
    if (show3D) map.easeTo({ center: a ? [a.lon, a.lat] : map.getZoom() < 14 ? GNV_CENTER : map.getCenter(), zoom: Math.max(map.getZoom(), a ? 18.8 : 16.5), pitch: 62, duration: 900 });
    else map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
    map.triggerRepaint();
  }, [ready, show3D]); // eslint-disable-line react-hooks/exhaustive-deps

  // A saved camera (demo views and links to them), after the 3D switch above so it has the last word. Only when a view is
  // asked for: switching 3D by hand later goes to the selected work.
  const viewN = usePaps((s) => s.viewN);
  useEffect(() => {
    const map = mapRef.current, v = usePaps.getState().view;
    if (!ready || !map || !v) return;
    aim.current = null;
    map.easeTo({ center: [v.lon, v.lat], zoom: v.zoom, pitch: v.pitch, bearing: v.bearing, duration: 900 });
  }, [ready, viewN]);

  useEffect(() => {
    if (!artReady || !artRef.current) return;
    const st = skyState(time, GNV_CENTER[1], GNV_CENTER[0]);
    artRef.current.setLighting({ sunAlt: st.sun.alt, sunAz: st.sun.az });
  }, [artReady, time]);

  // Fly to a selected work.
  useEffect(() => {
    const map = mapRef.current;
    const a = m?.arts.find((x) => x.id === selected);
    if (!ready || !map || !a || !fly) return;
    if (show3D) aimAt(a.id);
    map.easeTo({ center: [a.lon, a.lat], zoom: Math.max(map.getZoom(), show3D ? 18.8 : 15.5), duration: 800 });
  }, [ready, fly]); // eslint-disable-line react-hooks/exhaustive-deps

  // Funding tab: grants and calls on the map, the view the panel counts, and fly requests.
  const funding = useFunding();
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const on = tab === "funding" && !!funding.pkg;
    showGrantLayers(map, on);
    if (!on) return;
    const items = filterItems(allItems(funding.pkg!), { q: funding.q, sources: funding.sources, year: funding.year, bounds: null });
    setGrantData(map, items, filterCalls(funding.pkg!.calls, funding.q, todayIso(), null), funding.sel?.id ?? null);
  }, [ready, tab, funding.pkg, funding.q, funding.sources, funding.year, funding.sel]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || tab !== "funding") return;
    const report = () => { const b = map.getBounds(); useFunding.getState().set({ view: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] }); };
    report();
    map.on("moveend", report);
    return () => { map.off("moveend", report); };
  }, [ready, tab]);
  useEffect(() => {
    const map = mapRef.current, t = funding.flyTo;
    if (!ready || !map || !t) return;
    aim.current = null;
    map.easeTo({ center: [t.lon, t.lat], zoom: t.zoom, pitch: 0, duration: 900 });
  }, [ready, funding.flyTo?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // Collection tab, Florida scope: the statewide catalog replaces the Gainesville registry markers.
  const catalog = useCatalog();
  const bld = useBuildings();
  const statewide = tab === "collection" && catalog.scope === "florida";
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const on = statewide && !!catalog.pkg;
    showCatalogLayers(map, on);
    for (const id of ["art", "art-halo"]) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", statewide ? "none" : "visible");
    if (on) setCatalogData(map, onLand(filterWorks(allWorks(catalog.pkg!), { q: catalog.q, county: catalog.county, collection: catalog.collection,
      budgetOnly: catalog.budgetOnly, bounds: null }), catalog.land, bld.pkg), catalog.sel);
  }, [ready, statewide, catalog.pkg, catalog.q, catalog.county, catalog.collection, catalog.budgetOnly, catalog.land, catalog.sel, bld.pkg]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !statewide) return;
    const report = () => { const b = map.getBounds(); useCatalog.getState().set({ view: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] }); };
    report();
    map.on("moveend", report);
    return () => { map.off("moveend", report); };
  }, [ready, statewide]);
  useEffect(() => {
    const map = mapRef.current, t = catalog.flyTo;
    if (!ready || !map || !t) return;
    aim.current = null;
    map.easeTo({ center: [t.lon, t.lat], zoom: t.zoom, pitch: 0, duration: 900 });
  }, [ready, catalog.flyTo?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // Public buildings: the Buildings tab, or the overlay on the Collection tab.
  const facOn = tab === "buildings" || (tab === "collection" && bld.overlay);
  useEffect(() => { if (facOn) bld.load(); }, [facOn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const on = facOn && !!bld.pkg;
    showFacilityLayers(map, on);
    if (on) setFacilityData(map, bld.pkg!, filterFacilities(allFacilities(bld.pkg!), { q: bld.q, classes: bld.classes, since: bld.since, bounds: null }),
      bld.sel, bld.since ?? 2015);
  }, [ready, facOn, bld.pkg, bld.q, bld.classes, bld.since, bld.sel]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || tab !== "buildings") return;
    const report = () => { const b = map.getBounds(); useBuildings.getState().set({ view: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] }); };
    report();
    map.on("moveend", report);
    return () => { map.off("moveend", report); };
  }, [ready, tab]);
  useEffect(() => {
    const map = mapRef.current, t = bld.flyTo;
    if (!ready || !map || !t) return;
    aim.current = null;
    map.easeTo({ center: [t.lon, t.lat], zoom: t.zoom, pitch: 0, duration: 900 });
  }, [ready, bld.flyTo?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // One Saturday on the Streatery as a dot map (Streatery tab).
  const { proposals, econ, view } = usePaps();
  useEffect(() => {
    const src = ready && (mapRef.current?.getSource("saturday") as GeoJSONSource | undefined);
    if (!src) return;
    const v = tab === "streatery" && m && econ ? viewOf(!!view, proposals, econ.eventDays) : null;
    if (!v) { src.setData(EMPTY); return; }
    const flow = m!.data.cells.cols.ped[cellIndex(m!.data.cells, DEMO_SITE.lon, DEMO_SITE.lat)];
    const day = crossed(flow, 0, 0, contextOf(m!.data).days, m!.data.meta.seed, econ)[v === "market" ? "market" : "ordinary"];
    src.setData({ type: "FeatureCollection", features: crowdDots(day.without.passing).map((coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates } })) });
  }, [ready, m?.data, tab, proposals, econ, view]); // eslint-disable-line react-hooks/exhaustive-deps

  // Moving people and vehicles (Activity tab).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !m || tab !== "activity" || !agents) return;
    const { ctx } = contextOf(m.data);
    const crowd = new Crowd(ctx.roads, m.data.cells, m.data.meta.seed);
    const f = ctx.roads.f;
    const artXY = m.arts.map((a) => [(a.lon - f.west) * f.kx, (a.lat - f.south) * f.ky, m.imp.get(a.id)?.radius ?? 60] as const);
    const reset = () => {
      const c = map.getCenter(), b = map.getBounds();
      const r = Math.min(1500, ((b.getEast() - b.getWest()) * f.kx) / 2);
      crowd.reset((c.lng - f.west) * f.kx, (c.lat - f.south) * f.ky, r, Math.floor(usePaps.getState().minutes / 60) % 24);
    };
    reset();
    map.on("moveend", reset);
    let raf = 0, last = performance.now(), acc = 0;
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000); last = t; acc += dt;
      if (acc >= 1 / 30) {
        const pos = crowd.step(acc); acc = 0;
        (map.getSource("crowd") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: pos.map(([x, y, k]) => ({ type: "Feature",
          properties: { k, seen: artXY.some(([ax, ay, r]) => Math.abs(ax - x) < r && Math.hypot(ax - x, ay - y) < r) },
          geometry: { type: "Point", coordinates: [f.west + x / f.kx, f.south + y / f.ky] } })) });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); map.off("moveend", reset); (map.getSource("crowd") as GeoJSONSource | undefined)?.setData(EMPTY); };
  }, [ready, m?.data, m?.arts, tab, agents, Math.floor(minutes / 60)]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative h-full w-full">
      <div ref={ref} className="h-full w-full" role="application" aria-label="Map of public art in Gainesville" />
      <div className="absolute left-2 top-2 flex gap-1">
        <button onClick={() => setShow3D(!show3D)} aria-pressed={show3D} title="3D buildings and artworks lit by the Sun"
          className={`rounded border px-2 py-1 text-xs font-semibold ${show3D ? "border-[#b79cff] bg-[#b79cff]/20 text-[#b79cff]" : "border-ink-600 bg-ink-950/85 text-star-300 hover:bg-ink-800"}`}>3D</button>
      </div>
      {m && tab !== "funding" && tab !== "buildings" && tab !== "county" && !statewide && <div className="absolute right-12 top-2 z-10 w-[440px] max-w-[70%]"><KpiHud m={m} /></div>}
      {!m && <div className="absolute left-14 top-2 rounded bg-ink-900/90 px-2 py-1 text-[11px] text-star-300">Loading the art registry and city data…</div>}
      {ready && show3D && <CameraPad map={mapRef.current} maxPitch={75} resetPitch={62} className="max-sm:bottom-[8.5rem]" />}
      {tab !== "funding" && tab !== "buildings" && !statewide && <div className={`pointer-events-none absolute inset-x-2 ${show3D ? "bottom-14" : "bottom-9"} sm:inset-x-auto sm:bottom-10 sm:left-1/2 sm:w-[min(560px,70%)] sm:-translate-x-1/2`}><TimeBar /></div>}
      <Legend tab={statewide ? "florida" : tab} agents={agents} buildings={facOn} show3D={show3D} />
    </div>
  );
}

function Legend({ tab, agents, buildings, show3D }: { tab: string; agents: boolean; buildings: boolean; show3D: boolean }) {
  const [open, setOpen] = useState(false); // phones only: the map there is too small to keep the key on it
  return (<>
    <button onClick={() => setOpen(!open)} aria-expanded={open} className="absolute left-2 top-11 rounded border border-ink-600 bg-ink-950/85 px-2 py-1 text-xs text-star-300 sm:hidden">Key</button>
    <div className={`pointer-events-none absolute bottom-28 left-2 max-w-[240px] rounded-lg max-sm:bottom-auto max-sm:top-20 max-sm:z-10 ${open ? "" : "max-sm:hidden"} bg-ink-950/80 p-2 text-[10px] text-star-300 backdrop-blur max-sm:bg-ink-950/95`}>
      {tab === "florida" ? <div>Florida catalog (Public Art Archive): <span style={{ color: CATALOG_COLOR }}>●</span> work{" "}
        <span className="text-amber-400">●</span> with a published cost or valuation · circles: number of works, click to expand</div>
        : tab === "conservation" ? <div>Condition at the end: <span className="text-[#8fe38f]">●</span> good <span className="text-[#e3c34a]">●</span> fair <span className="text-[#f08a3c]">●</span> poor <span className="text-[#e0453a]">●</span> needs work</div>
        : <div className="flex flex-wrap gap-x-2">{Object.entries({ municipal: "City", county: "County", cra: "CRA", uf: "UF", private: "Private", partner: "Partner/other", proposed: "Proposed" }).map(([k, l]) =>
          <span key={k}><span style={{ color: PROVENANCE_COLOR[k] }}>●</span> {l}</span>)}<span>○ planned</span><span>· small: indoors</span></div>}
      {show3D && <div className="mt-1">3D works: simplified models, not scans</div>}
      {tab === "place" && <div className="mt-1">Heatmap: daily impressions a medium sculpture would get (low → <span className="text-[#ffdc96]">high</span>)</div>}
      {tab === "equity" && <div className="mt-1">Shading: median household income (darker purple = lower); <span className="text-[#f08ab8]">pink edge</span> low-income; rings ½ mile;
        <span className="text-amber-400"> East Gainesville</span>; <span className="text-[#5fd6c4]">GCRA</span> dashed</div>}
      {buildings && <div className="mt-1">Public buildings: {(Object.keys(CLASS_LABEL) as FacClass[]).map((c) =>
        <span key={c} className="mr-1.5"><span style={{ color: CLASS_COLOR[c] }}>■</span> {CLASS_LABEL[c]}</span>)}· outlines in Alachua County, circles
        elsewhere; brighter = built or expanded recently</div>}
      {tab === "funding" && <div className="mt-1">Arts funding: <span style={{ color: SOURCE_COLOR.NEA }}>●</span> NEA <span style={{ color: SOURCE_COLOR.NEH }}>●</span> NEH{" "}
        <span style={{ color: SOURCE_COLOR.IMLS }}>●</span> IMLS awards (circles: totals, click to expand) · <span style={{ color: SOURCE_COLOR.FL }}>◯</span> Florida awards by county
        · <span style={{ color: CALL_COLOR }}>○</span> open calls (budget)</div>}
      {tab === "activity" && <div className="mt-1">{agents ? <><span className="text-amber-400">●</span> vehicles <span className="text-[#5fd6c4]">●</span> people (illustrative) · </> : null}○ City counters (people/day)</div>}
    </div>
  </>);
}
