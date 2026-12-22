// glTF models for well-known works (model_url in the registry): which ones to hold, and loading them on demand. A
// model is loaded once however many works use it, only when the camera is close, and freed when the view moves on.
import type { Group, Material, Mesh, Object3D, Texture } from "three";

export const MODEL_ZOOM = 15;
const NEAR_M = 600, FAR_M = 900;      // load within NEAR_M of the view centre; keep until FAR_M, so small moves don't reload

/** The model files to hold for this view, given the works that have one, their distance and what is held already. */
export function modelsWanted(zoom: number, works: { url: string; dist: number }[], held: (url: string) => boolean): Set<string> {
  return new Set(zoom < MODEL_ZOOM ? [] : works.filter((w) => w.dist <= (held(w.url) ? FAR_M : NEAR_M)).map((w) => w.url));
}

/** Loaded models by file. A failed file is not asked for again until the view has left the work and come back. */
export class ModelStore<T> {
  private held = new Map<string, { value?: T }>();
  constructor(private load: (url: string) => Promise<T>, private free: (value: T) => void, private onReady: () => void) {}

  has = (url: string) => this.held.has(url);
  /** The model, or undefined while it loads or if it failed: the caller then shows its procedural mesh. */
  get = (url: string) => this.held.get(url)?.value;

  /** Hold exactly these files: start the missing ones, free the rest. */
  want(urls: Set<string>) {
    for (const [url, e] of this.held) if (!urls.has(url)) { this.held.delete(url); if (e.value) this.free(e.value); }
    for (const url of urls) {
      if (this.held.has(url)) continue;
      const e: { value?: T } = {};
      this.held.set(url, e);
      this.load(url).then((value) => {
        if (this.held.get(url) !== e) { this.free(value); return; }      // the view moved on while it loaded
        e.value = value;
        this.onReady();
      }, (err) => console.warn(`3D model ${url} did not load; showing the simple shape.`, err));
    }
  }
}

/** Load a .glb (y up, front +z) into the layer's frame (z up, front -y). The loader itself is fetched on first use. */
export async function loadGlb(url: string): Promise<Group> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.rotation.x = Math.PI / 2;
  return scene;
}

/** Free an object's geometry, materials and textures. Clones share them, so call it once per model. */
export function disposeObject(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const mat of [m.material].flat() as Material[]) {
      for (const t of Object.values(mat)) if ((t as Texture | null)?.isTexture) (t as Texture).dispose();
      mat.dispose();
    }
  });
}
