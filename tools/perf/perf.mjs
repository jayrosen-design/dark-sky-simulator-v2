// Measure how fast the built apps load and respond, in a hidden Edge or Chrome:
//   node tools/perf/perf.mjs [folder with a build, default web/dist] [runs, default 3] [app: dark or public, default both]
// Prints the median of the runs. The computer's other work changes these numbers, so compare builds back to back.
import { readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { openBrowser, serve, sleep } from "../browser.mjs";

const RUNS = Number(process.argv[3] ?? 3), median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const site = await serve(process.argv[2] ?? "web/dist");

/** One slider, moved as a hand would for `ms`: how long each step blocks the page, and the frames drawn meanwhile. */
const DRAG = (label, to, ms) => `(async()=>{const el=document.querySelector('input[type=range][aria-label="${label}"]');if(!el)return null;
  const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set,from=+el.value,t0=performance.now(),block=[],gaps=[];let last=t0,on=true;
  const tick=(t)=>{gaps.push(t-last);last=t;if(on)requestAnimationFrame(tick)};requestAnimationFrame(tick);
  for(let k=0;k<1;){k=Math.min(1,(performance.now()-t0)/${ms});const a=performance.now();set.call(el,Math.round(from+(${to}-from)*k));el.dispatchEvent(new Event("input",{bubbles:true}));
    await new Promise((r)=>setTimeout(r,0));block.push(performance.now()-a);await new Promise((r)=>requestAnimationFrame(()=>r()))}
  on=false;gaps.shift();const q=(v,p)=>v.sort((a,b)=>a-b)[Math.floor(p*(v.length-1))];
  return {step_ms:q(block,.5),worst_step_ms:q(block,1),fps:1000*gaps.length/(performance.now()-t0)}})()`;
const APPS = [
  { name: "Dark Sky", path: "dark-sky/", ready: `/Budget/.test(document.body.innerText)&&!!document.querySelector(".maplibregl-canvas")`, before: `[...document.querySelectorAll("button")].find((b)=>b.textContent.startsWith("Groveland"))?.click()`, drag: ["Intensity reduction", 60] },
  { name: "Public Art", path: "public-art/", ready: `/registry entries/.test(document.body.innerText)&&!!document.querySelector(".maplibregl-canvas")`, before: "0", drag: ["Time of day", 1200] },
];

async function run(app) {
  site.asked.clear();
  const page = await openBrowser({ width: 1440, height: 900 }), { js } = page;
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__long=[];new PerformanceObserver((l)=>{for(const e of l.getEntries())__long.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true})" });
  await page.goto(site.url + app.path);
  let ready = null;
  for (let i = 0; i < 400 && ready === null; i++) { await sleep(50); if (await js(app.ready)) ready = await js("performance.now()"); }
  await sleep(3500);
  const long = await js("__long.reduce((a,[,d])=>a+d-50,0)");
  const files = [...site.asked], raw = files.reduce((a, f) => a + statSync(f).size, 0);
  const gz = files.reduce((a, f) => a + (/\.(js|css|json|geojson|html|svg)$/.test(f) ? gzipSync(readFileSync(f)).length : statSync(f).size), 0);
  await js(app.before); await sleep(800);
  const drag = await js(DRAG(...app.drag, 2500));
  const heap = await js("performance.memory.usedJSHeapSize/1e6");
  await page.close();
  await sleep(700);
  return { ready_ms: ready, blocked_ms: long, files: files.length, raw_mb: raw / 1e6, gzip_mb: gz / 1e6, ...drag, heap_mb: heap };
}

for (const app of APPS.filter((a) => a.path.startsWith(process.argv[4] ?? ""))) {
  const all = [];
  for (let i = 0; i < RUNS; i++) all.push(await run(app));
  const keys = Object.keys(all[0]);
  console.log(app.name.padEnd(11), keys.map((k) => `${k} ${Number(median(all.map((x) => x[k] ?? NaN))).toFixed(k.endsWith("mb") ? 2 : 0)}`).join(" | "));
}
site.close();
process.exit(0);
