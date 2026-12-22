// 3D terrain, extruded buildings and light-source layers, shared by the apps' 3D maps and the Sites ground view.
// Terrain: AWS Terrain Tiles (Terrarium encoding; USGS 3DEP and other public DEMs), no key. Buildings: the
// OpenFreeMap/OpenMapTiles building layer (render_height).
import type { FeatureCollection, Point, Polygon } from "geojson";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import { emptyFC } from "./geo";
import { metersToPx } from "./maplibre";

const DEM = {
  type: "raster-dem" as const, tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
  encoding: "terrarium" as const, tileSize: 256, maxzoom: 15,
  attribution: "Terrain: <a href=\"https://registry.opendata.aws/terrain-tiles/\">AWS Terrain Tiles</a> (USGS 3DEP et al.)",
};

export const LAYERS_3D = ["hillshade-3d", "buildings-3d", "lamp-pools", "lamp-poles"] as const;

/** Add (hidden) 3D sources and layers once, after the style has loaded. */
export function add3DLayers(map: MlMap, beforeId?: string) {
  if (map.getSource("dem")) return;
  map.addSource("dem", DEM);
  map.addSource("dem-hs", DEM); // hillshade on its own source, as MapLibre recommends alongside terrain
  map.addLayer({ id: "hillshade-3d", type: "hillshade", source: "dem-hs", layout: { visibility: "none" },
    paint: { "hillshade-exaggeration": 0.5, "hillshade-shadow-color": "#05070d", "hillshade-highlight-color": "#5a6682", "hillshade-accent-color": "#1a1f2c" } }, beforeId);
  // No buildings when the outside basemap did not load.
  if (map.getSource("openmaptiles")) map.addLayer({ id: "buildings-3d", type: "fill-extrusion", source: "openmaptiles", "source-layer": "building", minzoom: 13,
    filter: ["!=", ["get", "hide_3d"], true], layout: { visibility: "none" },
    paint: { "fill-extrusion-color": "#34405a", "fill-extrusion-opacity": 0.85, "fill-extrusion-vertical-gradient": true,
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0] } });
  map.addSource("lamp-pools", { type: "geojson", data: emptyFC<Point>() });
  map.addLayer({ id: "lamp-pools", type: "circle", source: "lamp-pools", layout: { visibility: "none" },
    paint: { "circle-color": ["get", "color"], "circle-opacity": ["get", "o"], "circle-blur": 0.9, "circle-pitch-alignment": "map",
      "circle-radius": metersToPx("r") as never } });
  map.addSource("lamp-poles", { type: "geojson", data: emptyFC<Polygon>() });
  map.addLayer({ id: "lamp-poles", type: "fill-extrusion", source: "lamp-poles", minzoom: 12, layout: { visibility: "none" },
    paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "top"], "fill-extrusion-base": ["get", "base"], "fill-extrusion-opacity": 1 } });
}

/** Turn terrain + 3D layers on or off (withTerrain = false keeps the ground flat). */
export function set3D(map: MlMap, on: boolean, exaggeration = 1, withTerrain = true) {
  if (!map.getSource("dem")) return;
  map.setTerrain(on && withTerrain ? { source: "dem", exaggeration } : null);
  for (const id of LAYERS_3D) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
}

export function setLamps(map: MlMap, poles: FeatureCollection<Polygon>, pools: FeatureCollection<Point>) {
  (map.getSource("lamp-poles") as GeoJSONSource | undefined)?.setData(poles);
  (map.getSource("lamp-pools") as GeoJSONSource | undefined)?.setData(pools);
}
