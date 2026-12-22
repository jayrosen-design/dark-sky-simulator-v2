// Retake the README's pictures, or with january-talks.json the talks' spare pictures, from the built app (npm run build in web/ first):
//   node tools/screenshots/shots.mjs [plan, default dark-sky.json] [only pictures whose name starts with this]
// A plan lists pictures: the page's link, the steps to set the scene, and the file name. Needs the internet for the base map.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openBrowser, serve } from "../browser.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, "../..");
const plan = JSON.parse(readFileSync(resolve(HERE, process.argv[2] ?? "dark-sky.json"), "utf8")), out = process.env.SHOTS_OUT ?? join(ROOT, plan.out);
mkdirSync(out, { recursive: true });
const site = await serve(join(ROOT, "web/dist"));
let bad = 0;
for (const shot of plan.shots.filter((s) => s.file.startsWith(process.argv[3] ?? ""))) {
  const page = await openBrowser({ ...plan.screen, ...shot.screen, reducedMotion: true });
  try {
    await page.goto(site.url + (shot.page ?? plan.page) + (shot.link ?? ""));
    for (const step of [{ wait: plan.load }, ...shot.steps]) await page.do(step);
    writeFileSync(join(out, shot.file), await page.picture(88));
    console.log(shot.file, page.errors.length ? `PAGE ERRORS: ${[...new Set(page.errors)].join(" | ")}` : "");
    bad += page.errors.length;
  } catch (e) { bad++; console.log(shot.file, "FAILED:", e.message); }
  await page.close();
}
site.close();
process.exit(bad ? 1 : 0);
