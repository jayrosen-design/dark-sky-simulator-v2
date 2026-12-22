// A hidden Edge or Chrome, driven from Node: shared by the screenshot, film and speed tools in this folder.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EXE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);

// A clock the film recorder can hold and move by hand, so every frame shows exactly the next 1/30 s however long it takes
// to draw. Until held it passes everything through. Transitions and animations made with CSS follow it too.
const CLOCK = `(() => {
  const w = window, real = { now: performance.now.bind(performance), raf: w.requestAnimationFrame.bind(w), st: w.setTimeout.bind(w), ct: w.clearTimeout.bind(w) };
  const epoch = Date.now() - real.now(), RealDate = Date;
  let held = null, id = 1e9; const frames = new Map(), timers = new Map();
  performance.now = () => held ?? real.now();
  w.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(epoch + performance.now()); } static now() { return epoch + performance.now(); } };
  w.requestAnimationFrame = (f) => { frames.set(++id, f); const k = id; if (held === null) real.raf((t) => { const g = frames.get(k); if (held === null && g) { frames.delete(k); g(t); } }); return k; };
  w.cancelAnimationFrame = (k) => { frames.delete(k); };
  w.setTimeout = (f, ms = 0, ...a) => { if (held === null || typeof f !== "function") return real.st(f, ms, ...a); timers.set(++id, { at: held + (+ms || 0), f: () => f(...a) }); return id; };
  w.clearTimeout = (k) => { timers.delete(k); real.ct(k); };
  w.__clock = {
    hold() { held = real.now(); },
    async tick(ms) {
      held += ms;
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = (a.currentTime ?? 0) + ms; if (a.currentTime >= a.effect.getComputedTiming().endTime) a.finish(); }
      for (const [k, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= held && timers.delete(k)) t.f();
      const due = [...frames.values()]; frames.clear();
      for (const f of due) f(held);
      await new Promise((r) => real.st(r, 0));                       // let promises and messages (React, workers) land
    },
  };
})()`;

/** Open a page. `js` runs an expression in it, `do` one step of a plan (see STEPS), `errors` collects what it complained about. */
export async function openBrowser({ width = 1280, height = 720, scale = 1, mobile = false, reducedMotion = false, clock = false } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "tools-")), portFile = join(profile, "DevToolsActivePort");
  const browser = spawn(EXE, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars",
    // A new Edge profile signs itself in and adds the person's extensions, whose welcome tabs push the page into the background.
    "--disable-extensions", "--disable-sync", "--disable-features=msImplicitSignin,msEdgeImplicitSignin", "--disable-component-update", "--no-default-browser-check",
    ...(process.platform === "win32" ? ["--use-angle=d3d11"] : []), "about:blank"], { stdio: "ignore" });
  let tab;
  for (let i = 0; i < 80 && !tab; i++) {
    await sleep(250);
    try { tab = (await (await fetch(`http://127.0.0.1:${readFileSync(portFile, "utf8").split("\n")[0]}/json`)).json()).find((t) => t.type === "page"); } catch { /* still starting */ }
  }
  if (!tab) { browser.kill(); throw new Error("the browser didn't start"); }
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(), errors = [];
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); }
    else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  ws.onclose = () => { for (const f of waiting.values()) f({ error: { message: "the browser closed" } }); waiting.clear(); };
  let id = 0;
  const send = async (method, params = {}) => {
    if (ws.readyState !== WebSocket.OPEN) throw new Error(`${method}: the browser closed`);
    const m = await new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    if (m.error) throw new Error(`${method}: ${m.error.message}`);
    return m.result;
  };
  const js = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
  if (reducedMotion) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  if (clock) await send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
  const page = {
    send, js, errors,
    goto: async (url) => { await send("Page.navigate", { url: "about:blank" }); await send("Page.navigate", { url }); },   // via blank, or a link that differs only after # wouldn't reload
    picture: async (quality = 90) => Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality, optimizeForSpeed: true })).data, "base64"),
    close: async () => {
      const gone = new Promise((r) => { browser.once("exit", r); });
      await send("Browser.close").catch(() => undefined);
      await Promise.race([gone, sleep(5000)]);
      browser.kill();
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* still in use: Windows clears its temp folder in time */ }
    },
  };
  page.do = async (step) => { for (const [k, v] of Object.entries(step)) { if (!STEPS[k]) throw new Error(`unknown step "${k}"`); await STEPS[k](page, v); } };
  return page;
}

const KEYS = { Tab: 9, Enter: 13, Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
/** What a plan can ask for. */
export const STEPS = {
  wait: (_, ms) => sleep(ms),
  /** Press, once it is there (up to 20 s), the first visible button, tab, link, label or table row whose text starts with this. */
  click: async (p, text) => {
    const press = () => p.js(`(()=>{const b=[...document.querySelectorAll("button,[role=tab],a,label,summary,tr")].find((x)=>x.offsetParent&&x.textContent.trim().startsWith(${JSON.stringify(text)}));b?.click();return !!b})()`);
    for (let i = 0; !await press(); i++) { if (i === 40) throw new Error(`nothing to click: "${text}"`); await sleep(500); }
  },
  /** Bring the first text that starts with this to the top of its panel. */
  scroll: async (p, text) => {
    if (!await p.js(`(()=>{const h=[...document.querySelectorAll("h1,h2,h3,h4,p,div,span")].find((x)=>x.children.length===0&&x.offsetParent&&x.textContent.trim().startsWith(${JSON.stringify(text)}));h?.scrollIntoView({block:"start"});return !!h})()`)) throw new Error(`no such text: "${text}"`);
  },
  /** Set a slider, date or list, found by its label. */
  set: async (p, { label, to }) => {
    if (!await p.js(`(()=>{const el=document.querySelector('[aria-label=${JSON.stringify(label)}]')??[...document.querySelectorAll("label")].find((l)=>l.textContent.trim().startsWith(${JSON.stringify(label)}))?.querySelector("input,select");if(!el)return false;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,${JSON.stringify(to)});for(const e of ["input","change"])el.dispatchEvent(new Event(e,{bubbles:true}));return true})()`)) throw new Error(`no control: "${label}"`);
  },
  /** Press a key; the map takes it when it has the focus. */
  key: async (p, key) => {
    const k = { key, code: key, windowsVirtualKeyCode: KEYS[key] ?? key.charCodeAt(0), ...(key === "Enter" ? { text: "\r" } : {}) };
    for (const type of ["keyDown", "keyUp"]) await p.send("Input.dispatchKeyEvent", { type, ...k });
  },
  /** Put the pointer at x, y (pixels), and press there if `press`. */
  point: async (p, { x, y, press }) => {
    for (const d of [6, 2, 0]) { await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + d, y }); await sleep(120); }
    if (press) for (const type of ["mousePressed", "mouseReleased"]) await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  },
  /** Turn the wheel over x, y: each turn zooms the map in there by about one level, or out if `turns` is negative. */
  wheel: async (p, { x, y, turns }) => {
    for (let i = 0; i < Math.abs(turns); i++) { await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: -1000 * Math.sign(turns) }); await sleep(500); }
  },
  js: (p, code) => p.js(code),
};

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".geojson": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
/** Serve a built site from this computer. `asked` is the set of files requested so far. */
export async function serve(root) {
  const asked = new Set(), server = createServer((q, r) => {
    let f = join(root, decodeURIComponent(q.url.split("?")[0]));
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
    if (!existsSync(f)) { r.writeHead(404).end(); return; }
    asked.add(f);
    r.writeHead(200, { "content-type": TYPES[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f));
  });
  await new Promise((r) => { server.listen(0, "127.0.0.1", r); });
  return { url: `http://127.0.0.1:${server.address().port}/`, asked, close: () => server.close() };
}
