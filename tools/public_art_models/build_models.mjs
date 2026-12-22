// Makes the simplified 3D models of well-known works for the Public Art Policy Simulator (JAY-207, publicart/docs/adr/0008).
//
//   node tools/public_art_models/build_models.mjs        (needs web/node_modules; downloads nothing)
//
// Every shape below is original and schematic: built from what publicart/registry.yaml says about the work (what it
// depicts, type, material, published sizes), never from a photograph or a scan. What the registry does not say is
// guessed and listed beside each model as "Guessed". The app scales a model to the registry's height, so a measured
// height added there corrects the model too. Units are metres, y up, the front faces +z (the glTF convention).
import { mkdirSync, writeFileSync } from "node:fs";
import * as THREE from "../../web/node_modules/three/build/three.module.js";
import { GLTFExporter } from "../../web/node_modules/three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "../../web/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js";

const OUT = new URL("../../web/public/public-art/models/", import.meta.url);

// The exporter reads its buffers through the browser's FileReader, which node does not have.
globalThis.FileReader ??= class { readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend(); }); } };

const mat = (name, color, metalness, roughness) => new THREE.MeshStandardMaterial({ name, color, metalness, roughness });
// Metals are only partly metallic, as in web/src/publicart/map/meshes.ts (the scene has no sky for them to mirror).
const BRONZE = mat("bronze", 0x94703f, 0.35, 0.42), CONCRETE = mat("concrete", 0xa9a59b, 0, 0.95), STONE = mat("stone", 0x8f8c84, 0, 0.9);
const STAINLESS = mat("stainless steel", 0xc4c8cc, 0.35, 0.3);

const v = (p) => new THREE.Vector3(...p);
const smooth = (g) => { g.deleteAttribute("uv"); g.deleteAttribute("normal"); const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); return m; };

/** A rounded limb: a tube along a smooth curve through `pts`, with its own radius at each point, closed at both ends. */
function limb(pts, radii, along = 16, around = 10, flat = [1, 1, 1]) {
  const curve = new THREE.CatmullRomCurve3(pts.map(v)), g = new THREE.TubeGeometry(curve, along, 1, around), p = g.attributes.position;
  for (let i = 0; i <= along; i++) {
    const u = curve.getUtoTmapping(i / along) * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(u)), c = curve.getPointAt(i / along);
    const r = i === 0 || i === along ? 1e-3 : THREE.MathUtils.lerp(radii[k], radii[k + 1], u - k);
    for (let j = 0; j <= around; j++) {
      const q = i * (around + 1) + j;
      p.setXYZ(q, c.x + (p.getX(q) - c.x) * r, c.y + (p.getY(q) - c.y) * r, c.z + (p.getZ(q) - c.z) * r);
    }
  }
  return smooth(g.scale(...flat));
}
const ball = (at, r, squash = [1, 1, 1], w = 20, h = 14) => smooth(new THREE.SphereGeometry(r, w, h).scale(...squash).translate(...at));
const box = (at, size) => { const g = new THREE.BoxGeometry(...size).translate(...at); g.deleteAttribute("uv"); return g; };
const disc = (at, r, h, n = 40) => { const g = new THREE.CylinderGeometry(r, r, h, n).translate(...at); g.deleteAttribute("uv"); return g; };

/** One mesh per material, so a model costs one draw call for each. */
function model(name, parts) {
  const g = new THREE.Group();
  g.name = `${name} (simplified model, not a scan)`;
  for (const m of new Set(parts.map((p) => p[0]))) g.add(new THREE.Mesh(mergeGeometries(parts.filter((p) => p[0] === m).map((p) => p[1])), m));
  return g;
}

/** Sankofa (George Gadson, 2023). Registry: a statue of the Sankofa bird, on an existing 12 x 12 ft concrete slab.
 *  Drawn from the traditional symbol: a bird walking forward with its head turned back to an egg.
 *  Guessed: height (2.5 m, the registry's default), pose, proportions, dark metal finish (the material is not published). */
function sankofa() {
  const M = mat("dark metal (guessed)", 0x75665a, 0.3, 0.5), EGG = mat("egg", 0xb08d4c, 0.7, 0.35);
  const parts = [[CONCRETE, box([0, 0.06, 0], [3.66, 0.12, 3.66])]];
  parts.push([M, limb([[-0.62, 1.2, 0], [-0.3, 1.12, 0], [0.12, 1.16, 0], [0.5, 1.42, 0], [0.72, 1.8, 0], [0.62, 2.16, 0], [0.32, 2.3, 0]],
    [0.13, 0.34, 0.41, 0.33, 0.19, 0.13, 0.14], 36, 18, [1, 1, 0.8])]);
  parts.push([M, ball([0.3, 2.31, 0], 0.16, [1.15, 1, 0.9])], [M, limb([[0.2, 2.32, 0], [0.06, 2.28, 0], [-0.08, 2.2, 0]], [0.1, 0.06, 0.015], 8, 8)]);
  parts.push([EGG, ball([-0.13, 2.1, 0], 0.1, [0.85, 1.15, 0.85])]);
  for (const [x, y] of [[-1.2, 1.78], [-1.34, 1.5], [-1.3, 1.22]]) parts.push([M, limb([[-0.5, 1.2, 0], [-0.9, (y + 1.2) / 2 + 0.05, 0], [x, y, 0]], [0.12, 0.1, 0.03], 10, 8, [1, 1, 0.7])]);
  for (const s of [1, -1]) {
    parts.push([M, limb([[0.36, 1.32, s * 0.24], [0.02, 1.26, s * 0.33], [-0.52, 1.36, s * 0.24]], [0.14, 0.22, 0.03], 14, 10, [1, 1, 1])]);
    parts.push([M, limb([[0.1, 0.92, s * 0.13], [0.02 + s * 0.12, 0.55, s * 0.14], [0.06 + s * 0.16, 0.14, s * 0.15]], [0.12, 0.05, 0.045], 10, 8)]);
    for (const t of [-0.35, 0, 0.35]) parts.push([M, limb([[0.05 + s * 0.16, 0.15, s * 0.15], [0.18 + s * 0.16, 0.15, s * 0.15 + t * 0.2], [0.3 + s * 0.16, 0.13, s * 0.15 + t * 0.34]], [0.04, 0.03, 0.012], 5, 6)]);
  }
  return model("Sankofa", parts);
}

/** Bounce (Jenn Garrett, 2023). Registry: stainless-steel arcs with colorful finishes, topped with basketballs, volleyballs,
 *  cheer pompoms and pickleballs about three times life size; one basketball is 36 in across.
 *  Guessed: height (3 m, the registry's default), the number and layout of the arcs, every colour, the low base. */
function bounce() {
  const ORANGE = mat("basketball", 0xd9702a, 0.45, 0.38), SEAM = mat("seams", 0x2b2622, 0.3, 0.6), WHITE = mat("volleyball", 0xdfe3e6, 0.45, 0.35);
  const POM = mat("pompom", 0x2f6fc4, 0.45, 0.4), GREEN = mat("pickleball", 0xb9d13c, 0.45, 0.4);
  const parts = [[CONCRETE, disc([0, 0.06, 0], 1.25, 0.12)]];
  const seams = (at, r) => [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]].forEach((t) => {
    const g = new THREE.TorusGeometry(r, r * 0.022, 3, 28).rotateX(t[0]).rotateY(t[1]).rotateZ(0.35).translate(...at); parts.push([SEAM, smooth(g)]); });
  const pompom = (at, r) => {
    const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = r * (0.86 + 0.14 * Math.sin(q.x * 17) * Math.sin(q.y * 19) * Math.sin(q.z * 23 + 1)); p.setXYZ(i, q.x * k + at[0], q.y * k + at[1], q.z * k + at[2]); }
    parts.push([POM, smooth(g)]);
  };
  // [direction (deg), reach (m), height of the ball's centre (m), radius (m), kind]: life-size radii x 3
  for (const [deg, reach, y, r, kind] of [[100, 0.25, 2.543, 0.457, "basket"], [215, 0.95, 1.75, 0.457, "basket"], [330, 0.95, 2.05, 0.315, "volley"], [150, 1.0, 1.15, 0.315, "volley"],
    [30, 1.0, 1.35, 0.33, "pom"], [270, 0.75, 2.5, 0.3, "pom"], [60, 0.8, 2.15, 0.11, "pickle"], [185, 0.75, 2.45, 0.11, "pickle"], [300, 1.1, 1.0, 0.11, "pickle"]]) {
    const a = (deg * Math.PI) / 180, at = [Math.cos(a) * reach, y, Math.sin(a) * reach], foot = [-Math.cos(a) * 0.35, 0.1, -Math.sin(a) * 0.35];
    parts.push([STAINLESS, limb([foot, [foot[0] * 0.75, y * 0.55, foot[2] * 0.75], [at[0] * 0.35, y * 0.93 + 0.05, at[2] * 0.35], [at[0], y - r * 0.6, at[2]]], [0.045, 0.045, 0.04, 0.035], 14, 7)]);
    if (kind === "pom") pompom(at, r); else parts.push([{ basket: ORANGE, volley: WHITE, pickle: GREEN }[kind], ball(at, r, [1, 1, 1], r > 0.2 ? 20 : 12, r > 0.2 ? 13 : 8)]);
    if (kind === "basket" || kind === "volley") seams(at, r);
  }
  return model("Bounce", parts);
}

/** Statue honoring Alachua County firefighters, Station 80 (Steven Whyte, 2024). Registry: a bronze of "a young female
 *  firefighter ready for duty".
 *  Guessed: height (2.5 m with the plinth, the registry's default), the plain standing pose, helmet, coat, boots, the plinth. */
function firefighter() {
  const P = 0.4, parts = [[STONE, box([0, P / 2, 0], [0.8, P, 0.8])]], b = (g) => parts.push([BRONZE, g.translate(0, P, 0)]);
  b(limb([[0, 0.74, 0], [0, 0.86, 0], [0, 1.12, 0], [0, 1.38, 0.01], [0, 1.56, 0], [0, 1.66, 0]], [0.27, 0.262, 0.205, 0.235, 0.16, 0.08], 28, 20, [1, 1, 0.66]));   // turnout coat
  for (const y of [0.83, 1.16]) b(smooth(new THREE.TorusGeometry(y > 1 ? 0.208 : 0.268, 0.014, 6, 32).rotateX(Math.PI / 2).scale(1, 1.6, 0.68).translate(0, y, 0)));         // bands on the coat
  b(limb([[0, 1.55, 0], [0, 1.66, 0.005], [0, 1.76, 0.01]], [0.075, 0.062, 0.06], 6, 12));
  b(ball([0, 1.83, 0.012], 0.115, [0.82, 1.08, 0.95]));
  b(smooth(new THREE.SphereGeometry(0.135, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.92, 0.95, 1.12).translate(0, 1.87, 0)));                                      // helmet
  b(smooth(new THREE.CylinderGeometry(0.15, 0.2, 0.03, 28).scale(0.86, 1, 1.2).rotateX(-0.08).translate(0, 1.872, -0.03)));                                             // its brim
  b(limb([[0, 1.93, -0.125], [0, 2, 0], [0, 1.93, 0.125]], [0.02, 0.022, 0.02], 10, 6));                                                                           // its ridge
  b(box([0, 1.94, 0.15], [0.085, 0.1, 0.018]));                                                                                                                       // its front shield
  for (const s of [1, -1]) {
    b(limb([[s * 0.1, 0.86, 0], [s * 0.115, 0.46, 0.015], [s * 0.125, 0.12, 0]], [0.13, 0.108, 0.092], 12, 14));                                                          // trousers
    b(limb([[s * 0.125, 0.34, 0], [s * 0.127, 0.2, 0], [s * 0.128, 0.06, 0]], [0.1, 0.098, 0.09], 6, 14));                                                                // boot shaft
    b(limb([[s * 0.128, 0.065, -0.1], [s * 0.132, 0.07, 0.03], [s * 0.142, 0.045, 0.19]], [0.07, 0.078, 0.05], 10, 12, [1, 0.85, 1]));                                      // boot
    b(limb([[s * 0.12, 1.5, 0], [s * 0.225, 1.42, 0], [s * 0.285, 1.18, -0.01], [s * 0.3, 0.93, 0.06]], [0.085, 0.085, 0.07, 0.058], 16, 12));                             // sleeve
    b(ball([s * 0.303, 0.86, 0.072], 0.05, [0.75, 1.25, 1], 12, 10));                                                                                                   // hand
  }
  return model("Station 80 firefighter", parts);
}

/** Alachua, "The French Fries" (John Henry, 1987). Registry: yellow painted metal, 9.75 m high, lit.
 *  Guessed: the number, thickness and angles of the beams, and the footprint. */
function frenchFries() {
  const YELLOW = mat("yellow paint", 0xe5b91c, 0.05, 0.5), parts = [];
  // [foot x, foot z, head x, head z, height of the head (m)]
  for (const [x0, z0, x1, z1, y] of [[-0.9, 0.3, 1.7, -0.5, 9.6], [0.9, 0.2, -1.8, 0.4, 8.6], [0.1, -0.7, 0.5, 1.3, 9.1], [1.5, 0.7, -0.4, -1.4, 7.4], [-1.6, -0.5, -0.6, 1.2, 6.8],
    [0.5, 1.2, 2.7, 0.9, 6.0], [-0.4, 1.0, -2.8, -0.7, 5.6], [1.9, -0.8, 1.2, 0.6, 4.7]]) {
    const a = v([x0, 0, z0]), d = v([x1, y, z1]).sub(a), g = new THREE.BoxGeometry(0.42, d.length(), 0.42);
    g.deleteAttribute("uv");
    parts.push([YELLOW, g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v([0, 1, 0]), d.clone().normalize())).translate(...a.addScaledVector(d, 0.5).toArray())]);
  }
  return model("Alachua", parts);
}

mkdirSync(OUT, { recursive: true });
for (const [file, make] of Object.entries({ sankofa, bounce, firefighter, "french-fries": frenchFries })) {
  const m = make(), size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
  const glb = await new GLTFExporter().parseAsync(m, { binary: true });
  writeFileSync(new URL(`${file}.glb`, OUT), Buffer.from(glb));
  const tris = m.children.reduce((s, c) => s + (c.geometry.index?.count ?? c.geometry.attributes.position.count) / 3, 0);
  console.log(`${file}.glb  ${(glb.byteLength / 1024).toFixed(1)} KB  ${tris} triangles  ${m.children.length} meshes  ${size.toArray().map((x) => x.toFixed(2)).join(" x ")} m`);
}
