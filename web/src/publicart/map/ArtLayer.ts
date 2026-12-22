// Three.js artworks drawn inside the MapLibre map (a "3d" custom layer sharing the map's WebGL context and depth
// buffer, so buildings and art occlude each other). The scene lives in a local east-north-up metre frame whose
// origin is re-centred near the view as the map moves (keeps float32 precision at street level). The Sun from the
// shared astronomy code lights it, with ground shadows; at night only lit works are lit, by a fixed pool of
// spotlights (a fixed count avoids shader recompiles as the view changes). Works with a model_url swap their
// procedural mesh for the glTF model when the camera is close (publicart/docs/adr/0008).
import * as THREE from "three";
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from "maplibre-gl";
import { maplibregl } from "../../shared/map/maplibre";
import { lightAt } from "./light";
import { buildArtwork, facing, shadowed, type ArtSpec } from "./meshes";
import { disposeObject, loadGlb, ModelStore, modelsWanted } from "./models";

export interface PlacedArt extends ArtSpec { lon: number; lat: number; model_url?: string | null }
export interface Lighting { sunAlt: number; sunAz: number } // degrees; azimuth clockwise from north

/** A work in the scene: its procedural mesh, the model shown in its place while one is loaded, and its patch of ground. */
interface Item { art: PlacedArt; root: THREE.Group; mesh: THREE.Group; model?: THREE.Object3D; source?: THREE.Group; pad: THREE.Mesh; contact: THREE.Mesh }

const SPOTS = 8;
const RECENTRE_M = 1500;
const SUN_M = 1500;        // how far up the light ray the shadow camera sits

/** White, solid out to `from` (0-1 of the radius) and fading to nothing at the rim: ground patches and contact shadows. */
function fadeTexture(from: number) {
  const n = 64, px = new Uint8Array(n * n * 4).fill(255);
  for (let i = 0; i < n * n; i++) px[i * 4 + 3] = 255 * (1 - THREE.MathUtils.smoothstep(Math.hypot((i % n) + 0.5 - n / 2, Math.floor(i / n) + 0.5 - n / 2) / (n / 2), from, 1));
  const t = new THREE.DataTexture(px, n, n);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class ArtLayer implements CustomLayerInterface {
  id = "paps-art-3d";
  type = "custom" as const;
  renderingMode = "3d" as const;
  private map!: MlMap;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private sun = new THREE.DirectionalLight(0xffffff, 0);
  private hemi = new THREE.HemisphereLight(0xbcd2ff, 0x2a2f3a, 0.4);
  private spots: THREE.SpotLight[] = [];
  private items: Item[] = [];
  private models = new ModelStore<THREE.Group>(loadGlb, disposeObject, () => { this.items.forEach(this.dress); this.map.triggerRepaint(); });
  // One circle and two materials serve every work's ground patch. The dark basemap hides shadows, so each work stands
  // on a faint lit patch that shows its shadow by day and its pool of lamplight at night.
  private disc = new THREE.CircleGeometry(1, 32);
  private padMat = new THREE.MeshLambertMaterial({ color: 0x77736a, map: fadeTexture(0.65), transparent: true, opacity: 0.42, depthWrite: false });
  private contactMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: fadeTexture(0.1), transparent: true, opacity: 0.6, depthWrite: false });
  private origin: [number, number] = [-82.325, 29.652];
  private originMerc = maplibregl.MercatorCoordinate.fromLngLat(this.origin, 0);
  private lighting: Lighting = { sunAlt: 45, sunAz: 180 };
  private sunDir = new THREE.Vector3(0, -0.5, 0.87);
  private lamps = 0;
  private compiled: "no" | "running" | "yes" = "no";
  private shadowDirty = true;
  visible = true;

  onAdd(map: MlMap, gl: WebGL2RenderingContext) {
    this.map = map;
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.radius = 1.8;
    this.hemi.position.set(0, 0, 1);                                      // the sky is up (+z), not north (three's default +y)
    this.scene.add(this.sun, this.sun.target, this.hemi);
    for (let k = 0; k < SPOTS; k++) {
      const s = new THREE.SpotLight(0xffe2b8, 0, 40, Math.PI / 5, 0.6, 1.2);
      this.spots.push(s);
      this.scene.add(s, s.target);
    }
    map.on("moveend", this.onMoveEnd);
  }

  onRemove() {
    this.map.off("moveend", this.onMoveEnd);
    this.models.want(new Set());
    this.clear();
    for (const x of [this.disc, this.padMat.map!, this.padMat, this.contactMat.map!, this.contactMat, this.sun.shadow]) x.dispose();
    this.renderer.dispose();
  }

  private onMoveEnd = () => {
    const c = this.map.getCenter();
    const d = this.metresFromOrigin(c.lng, c.lat);
    if (Math.hypot(d[0], d[1]) > RECENTRE_M) { this.setOrigin([c.lng, c.lat]); }
    this.syncModels();
    this.map.triggerRepaint();
  };

  /** Hold the models of the works near the view (none in 2D or from far off), and show whichever have loaded. */
  private syncModels() {
    const c = this.map.getCenter(), [cx, cy] = this.metresFromOrigin(c.lng, c.lat);
    const works = this.items.filter((it) => it.art.model_url).map((it) => ({ url: it.art.model_url!, dist: Math.hypot(it.root.position.x - cx, it.root.position.y - cy) }));
    this.models.want(modelsWanted(this.visible ? this.map.getZoom() : 0, works, this.models.has));
    this.items.forEach(this.dress);
  }

  /** Show the work's model if it is loaded, scaled to the registry's height; otherwise its procedural mesh. */
  private dress = (it: Item) => {
    const source = it.art.model_url ? this.models.get(it.art.model_url) : undefined;
    if (source === it.source && it.contact.parent) return;
    if (it.model) it.root.remove(it.model);
    it.source = source;
    it.model = source?.clone();                                           // clones share geometry and materials
    it.mesh.visible = !it.model;
    const box = new THREE.Box3().setFromObject(it.model ?? it.mesh), k = it.model ? it.art.height / box.max.z : 1;
    if (it.model) {
      it.model.scale.setScalar(k);
      it.root.add(shadowed(it.model));
    }
    // The ground patches follow the footprint of whatever is shown.
    const at = box.getCenter(new THREE.Vector3()).multiplyScalar(k), half = box.getSize(new THREE.Vector3()).multiplyScalar(k / 2);
    it.contact.position.set(at.x, at.y, 0.05);
    it.contact.scale.set(half.x * 1.3 + 0.3, half.y * 1.3 + 0.3, 1);
    it.pad.position.set(at.x, at.y, 0.03);
    it.pad.scale.set(half.x + 1 + half.z * 2.5, half.y + 1 + half.z * 2.5, 1);
    it.root.add(it.pad, it.contact);
    this.shadowDirty = true;
  };

  private metresFromOrigin(lon: number, lat: number): [number, number] {
    const k = Math.cos((this.origin[1] * Math.PI) / 180);
    return [(lon - this.origin[0]) * 111320 * k, (lat - this.origin[1]) * 111320];
  }

  private setOrigin(o: [number, number]) {
    this.origin = o;
    this.originMerc = maplibregl.MercatorCoordinate.fromLngLat(o, 0);
    for (const it of this.items) { const [x, y] = this.metresFromOrigin(it.art.lon, it.art.lat); it.root.position.set(x, y, 0); }
    this.shadowDirty = true;
  }

  private clear() {
    for (const it of this.items) { this.scene.remove(it.root); disposeObject(it.mesh); }
    this.items = [];
  }

  /** Replace the set of artworks. */
  setArtworks(arts: PlacedArt[]) {
    this.clear();
    this.items = arts.map((art) => {
      const root = new THREE.Group(), mesh = buildArtwork(art), pad = new THREE.Mesh(this.disc, this.padMat), contact = new THREE.Mesh(this.disc, this.contactMat);
      const [x, y] = this.metresFromOrigin(art.lon, art.lat);
      root.position.set(x, y, 0);
      root.rotation.z = facing(art.bearing);
      root.add(mesh);
      pad.receiveShadow = true;
      pad.renderOrder = -2; contact.renderOrder = -1;                      // under see-through works such as glass fences
      this.scene.add(root);
      return { art, root, mesh, pad, contact };
    });
    this.syncModels();
    this.map?.triggerRepaint();
  }

  setLighting(l: Lighting) {
    this.lighting = l;
    this.applyLighting();
    this.map?.triggerRepaint();
  }

  private applyLighting() {
    const { sunAlt, sunAz } = this.lighting, l = lightAt(sunAlt);
    const a = (sunAz * Math.PI) / 180, h = (Math.max(sunAlt, 1) * Math.PI) / 180;
    this.sunDir.set(Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h));
    this.sun.intensity = l.sun;
    this.sun.color.setRGB(...(l.sunColor as [number, number, number]), THREE.SRGBColorSpace);
    this.hemi.intensity = l.sky;
    this.hemi.color.setRGB(...(l.skyColor as [number, number, number]), THREE.SRGBColorSpace);
    this.lamps = l.lamps;
    // The map's own buildings take the same Sun direction and the colour of the hour.
    this.map.setLight({ anchor: "map", position: [1.5, sunAz, 90 - Math.max(sunAlt, 5)], intensity: 0.2 + 0.1 * Math.min(3, l.sun), color: "#ffffff" });
    if (this.map.getLayer("buildings-3d")) this.map.setPaintProperty("buildings-3d", "fill-extrusion-color", `rgb(${l.map.map((v) => Math.round(v * 255)).join(",")})`);
    this.shadowDirty = true;
  }

  /** Aim the night spotlights at the lit artworks nearest the view centre. */
  private placeSpots() {
    const c = this.map.getCenter(), [cx, cy] = this.metresFromOrigin(c.lng, c.lat);
    const lit = this.lamps ? this.items.filter((it) => it.art.lit)
      .map((it) => ({ it, d: Math.hypot(it.root.position.x - cx, it.root.position.y - cy) })).sort((p, q) => p.d - q.d).slice(0, SPOTS) : [];
    this.spots.forEach((s, k) => {
      const t = lit[k]?.it;
      if (!t) { s.intensity = 0; return; }
      const H = t.art.height, b = (t.art.bearing * Math.PI) / 180;
      const off = 3 + H * 0.6;
      s.position.set(t.root.position.x + Math.sin(b) * off, t.root.position.y + Math.cos(b) * off, H * 0.9 + 1.5);
      s.target.position.set(t.root.position.x, t.root.position.y, H * 0.45);
      s.distance = off * 3 + H * 2;
      s.intensity = (20 + H * 8) * this.lamps;
    });
  }

  render(_gl: WebGL2RenderingContext, opts: CustomRenderMethodInput) {
    if (!this.visible || !this.items.length) return;
    const s = this.originMerc.meterInMercatorCoordinateUnits();
    const model = new THREE.Matrix4().makeTranslation(this.originMerc.x, this.originMerc.y, this.originMerc.z ?? 0).scale(new THREE.Vector3(s, -s, s));
    const full = new THREE.Matrix4().fromArray(opts.defaultProjectionData.mainMatrix as unknown as number[]).multiply(model);
    // MapLibre gives one combined matrix. Split it at the eye (the point it sends to clip (0, 0, 1, 0)), so that three has a
    // real camera position for highlights and can leave out works that are off screen.
    const e = full.clone().invert().elements;
    this.camera.position.set(e[8] / e[11], e[9] / e[11], e[10] / e[11]);
    this.camera.projectionMatrix.copy(full).multiply(model.makeTranslation(this.camera.position));
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    // The shadow camera covers the art around the view centre, more finely when closer. It is re-aimed only after the view
    // has moved a fair part of its span, so a small pan does not redraw the shadows.
    const c = this.map.getCenter(), [cx, cy] = this.metresFromOrigin(c.lng, c.lat);
    const span = Math.min(900, Math.max(25, 40000 / 2 ** (this.map.getZoom() - 10)));
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera, target = this.sun.target.position;
    if (sc.right !== span) {
      sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = SUN_M - 1.5 * span; sc.far = SUN_M + 1.5 * span;
      sc.updateProjectionMatrix();
      this.shadowDirty = true;
    }
    if (Math.hypot(target.x - cx, target.y - cy) > span * 0.2) { target.set(cx, cy, 0); this.shadowDirty = true; }
    this.sun.position.copy(target).addScaledVector(this.sunDir, SUN_M);
    this.placeSpots();
    this.renderer.resetState();
    // The first time, let the browser build the shaders in the background: drawing at once would freeze the map meanwhile.
    if (this.compiled !== "yes") {
      if (this.compiled === "no") this.renderer.compileAsync(this.scene, this.camera).then(() => { this.compiled = "yes"; this.map.triggerRepaint(); });
      this.compiled = "running";
      return;
    }
    if (this.shadowDirty && this.sun.intensity) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty = false; }
    this.renderer.render(this.scene, this.camera);
  }
}
