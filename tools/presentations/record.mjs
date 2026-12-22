// Record a clip of the app: node record.mjs clip.json out.mp4 ffmpeg [scene]
// The page's clock is stopped and moved on 1/30 s per picture (tools/browser.mjs), so the film is smooth however slowly the
// computer draws. A picture can take over a second, nearly all of it waiting, so scenes are filmed side by side, each in its own browser.
// A file with `scenes` makes one film of several pages, with a fade between them, in the film's `accent` color. A scene's `in` lists the shorter cuts it belongs to, saved
// beside the film as out-<cut>.mp4; `scene` films only the scene of that name.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openBrowser, serve } from "../browser.mjs";

const [, , spec, out, ffmpeg, only] = process.argv, clip = JSON.parse(readFileSync(spec, "utf8")), FPS = Number(process.env.FPS ?? 30);   // FPS=2 makes a quick draft
const scenes = (clip.scenes ?? [clip]).filter((s) => !only || s.name === only);
const site = clip.scenes && await serve(fileURLToPath(new URL("../../web/dist", import.meta.url)));
const AT_ONCE = Number(process.env.AT_ONCE ?? 6);

// Drawn over the page: a caption (*stars* mark the words in the accent color), a title card, and the black that fades between scenes.
const OVER = `(() => {
  const ACCENT = ${JSON.stringify(clip.accent ?? "#ffb347")};
  const el = (css) => Object.assign(document.createElement("div"), { style: "position:fixed;z-index:9999;pointer-events:none;font-family:Inter,'Segoe UI',sans-serif;color:#f4f1e8;" + css });
  const words = (box, text) => text.split("*").forEach((t, i) => box.append(Object.assign(document.createElement("span"), { textContent: t, style: i % 2 ? "color:" + ACCENT : "" })));
  const black = el("inset:0;background:#05070d;opacity:0"); let caption, card;
  const line = (box, css, text) => { const d = document.createElement("div"); d.style = css; words(d, text); box.append(d); };
  window.__over = {
    fade(o) { if (!black.isConnected) document.body.append(black); black.style.opacity = o; },
    caption(c) {
      caption?.remove(); caption = null;
      if (!c) return;
      caption = el("left:" + (c.x ?? 450) + "px;bottom:" + (c.y ?? 130) + "px;max-width:640px;padding:10px 18px;background:rgba(5,7,13,.9);border-left:3px solid " + ACCENT + ";border-radius:4px");
      line(caption, "font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:" + ACCENT, c.tag);
      line(caption, "font-size:22px;font-weight:600;line-height:1.3", c.text);
      document.body.append(caption);
      caption.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 450, easing: "ease-out" });
    },
    card(c) {
      card?.remove(); card = null;
      if (!c) return;
      card = el("inset:0;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:0 90px;background:linear-gradient(90deg,rgba(5,7,13,.92),rgba(5,7,13,.6) 50%,rgba(5,7,13,0) 80%),linear-gradient(0deg,#05070d 17%,rgba(5,7,13,0) 32%)");
      line(card, "font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:" + ACCENT, c.tag);
      line(card, "font-size:58px;font-weight:700;line-height:1.08;max-width:820px", c.title);
      for (const t of [c.text].flat()) line(card, "font-size:22px;line-height:1.45;max-width:760px;color:#cfd3e0", t);
      document.body.append(card);
    },
  };
})()`;

/** Film one scene to a file. Returns its length in pictures. */
async function record(scene, file) {
  const page = await openBrowser({ width: 1280, height: 720, scale: 1.5, clock: true });
  const film = spawn(ffmpeg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "18", file], { stdio: ["pipe", "inherit", "inherit"] });
  let shot = 0;
  const frame = async () => {
    await page.js(`__clock.tick(${1000 / FPS})`);
    if (!film.stdin.write(await page.picture(92))) await new Promise((r) => { film.stdin.once("drain", r); });
    shot++;
  };
  const run = async (ms, each) => { const n = Math.max(1, Math.round((ms * FPS) / 1000)); for (let i = 1; i <= n; i++) { const t = i / n; await each?.(t * t * (3 - 2 * t)); await frame(); } };   // eased: starts and stops gently

  /** Steps that take film time; any other step (see tools/browser.mjs) happens between two pictures. */
  const FILMED = {
    wait: (ms) => run(ms),
    // Move a slider, found by its label, as a hand would.
    slide: async ({ label, to, ms = 2000 }) => {
      const found = `document.querySelector('input[type=range][aria-label=${JSON.stringify(label)}]')`;
      if (!await page.js(`!!${found}`)) throw new Error(`no slider: "${label}"`);
      const from = await page.js(`(${found}.scrollIntoView({block:"nearest"}),+${found}.value)`);
      await run(ms, (k) => page.do({ set: { label, to: String(from + (to - from) * k) } }));
    },
    // Drag from one point to another (pixels of a 1280 x 720 page), with the right button to turn and tilt a map.
    drag: async ({ from, to, ms = 2000, button = "left" }) => {
      const at = (type, [x, y]) => page.send("Input.dispatchMouseEvent", { type, x, y, button, buttons: button === "left" ? 1 : 2, clickCount: 1 });
      await at("mousePressed", from);
      await run(ms, (k) => at("mouseMoved", [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]));
      await at("mouseReleased", to);
    },
  };

  const filmed = async (s) => { for (const [k, v] of Object.entries(s)) await (FILMED[k] ? FILMED[k](v) : page.do({ [k]: v })); };
  const over = (what, v) => page.js(`__over.${what}(${JSON.stringify(v)})`);
  const fade = (from, to) => run(400, (k) => over("fade", from + (to - from) * k));

  try {
    await page.goto(scene.url ?? site.url + scene.page);
    for (const s of scene.before ?? []) await page.do(s);                              // set the scene off camera
    await page.js(OVER);
    await page.js("__clock.hold()");
    if (scene.card) await over("card", scene.card);
    if (scene.caption) await over("caption", scene.caption);
    if (scenes.length > 1) await fade(1, 0);
    for (const s of scene.steps) { if ("caption" in s) await over("caption", s.caption); else await filmed(s); }
    if (scenes.length > 1) await fade(0, 1);
  } finally {
    await page.close();
    film.stdin.end();
    await new Promise((r) => { film.on("close", r); });
  }
  if (!shot) throw new Error("no pictures were taken");
  return shot;
}

const parts = mkdtempSync(join(tmpdir(), "film-")), file = (i) => join(parts, `${i}.mp4`), queue = [...scenes.keys()], lengths = [];
const splice = (which, to) => {                                                         // put scenes one after another, without encoding them again
  writeFileSync(join(parts, "list.txt"), which.map((i) => `file '${i}.mp4'`).join("\n"));
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-f", "concat", "-i", join(parts, "list.txt"), "-c", "copy", "-movflags", "+faststart", to]);
  console.log(`${to}: ${(which.reduce((n, i) => n + lengths[i], 0) / FPS).toFixed(1)} s`);
};
let failed = null;
await Promise.all(Array.from({ length: Math.min(AT_ONCE, scenes.length) }, async () => {
  while (queue.length && !failed) {
    const i = queue.shift(), name = scenes[i].name ?? "clip";
    try { lengths[i] = await record(scenes[i], file(i)); console.log(`${name}: ${(lengths[i] / FPS).toFixed(1)} s`); }
    catch (e) { failed ??= `${name}: ${e.message}`; }
  }
}));
if (!failed) {
  splice([...scenes.keys()], out);
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-i", out, "-frames:v", "1", out.replace(/mp4$/, "jpg")]);
  if (!only) for (const cut of new Set(scenes.flatMap((s) => s.in ?? []))) splice([...scenes.keys()].filter((i) => scenes[i].in?.includes(cut)), out.replace(/\.mp4$/, `-${cut}.mp4`));
}
rmSync(parts, { recursive: true, force: true });
if (failed) { console.error(failed); process.exit(1); }
process.exit(0);
