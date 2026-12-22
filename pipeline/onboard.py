"""Start a data package for a Florida county the app does not cover yet (JAY-190, docs/onboarding-a-county.md).

    python -m pipeline.onboard 12069                                  Lake County, streetlights estimated from homes
    python -m pipeline.onboard 12069 --lights lights.geojson          the same with a streetlight layer (or the CSV template)
    python -m pipeline.onboard 12069 --viirs --ee-project <project>   fetch satellite radiance first, with your own sign-in
    python -m pipeline.onboard 12075                                  Levy or Alachua: how far off is the estimate?

Writes onboarding/<fips>/manifest.yaml and a preview, data_raw/onboarding/<fips>/report.html. It never writes to counties/ or web/,
so nothing here reaches the app. Every number is an uncalibrated planning projection.
"""
from __future__ import annotations

import argparse
import base64
import datetime
import html
import json
import math
import re
import struct
import time
import zlib
from collections import Counter
from contextlib import contextmanager
from itertools import pairwise
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np
import requests
import yaml
from shapely.geometry import shape

from engine import bortle, garstang
from engine.flux import TERMS, effective_flux
from engine.grid import KM_PER_DEG_LAT, accumulate_points, convolve, sample_bilinear
from ingest import census, common, inventory, light_inventory, viirs_gee

from . import build, viirs_mode
from . import rasterize as R
from .config import ROOT, load_county, load_region, load_seed, p
from .encode import decode_log16, read_codes

DATA = ROOT / "web" / "public" / "dark-sky" / "data"   # read only: the scale, rates and kernels of the package that shipped
ONBOARDING = ROOT / "onboarding"                       # not counties/: the accuracy baseline fingerprints everything in there
TEMPLATE = "12083"                                     # Marion: a county with no inventory, so its stocks are the fallback
PAUSE = {"overpass-api.de": 60}                        # seconds between requests to one site (1 for the others)
OUTSIDE = "outside towns"
ENOUGH = 0.5   # my judgment: a list shorter than half the estimate is probably one owner's part, so it can't replace the estimate
MARK = "# ---- Below: written by pipeline.onboard on every run. Edit above this line only.\n"
FITTED = "The brightness scale was fitted to ten sites in Alachua and Levy counties. "
UNTESTED = FITTED + "It has not been tested in this county. Every result is an uncalibrated planning projection."
OWN_SITES = FITTED + "Some of them are in this county, so this is no independent test of it. Every result is an uncalibrated planning projection."


class Plain(yaml.SafeDumper):
    """Without the &id001 references yaml writes when two stocks share a value: people edit these files."""
    ignore_aliases = lambda self, data: True


def dump(o):
    return yaml.dump(o, Dumper=Plain, sort_keys=False, allow_unicode=True, width=160, default_flow_style=None)


@contextmanager
def swapped(*changes):
    """Set module attributes for a while (as pipeline.baseline does), so the shipped code runs unchanged on another county."""
    old = [(m, k, getattr(m, k)) for m, k, _ in changes]
    for m, k, v in changes:
        setattr(m, k, v)
    try:
        yield
    finally:
        for m, k, v in old:
            setattr(m, k, v)


# ---------------------------------------------------------------- network

class Stopped(SystemExit):
    """A site refused or failed. Not a RuntimeError, because the connectors answer those with retries and a mirror site."""


def polite(sent: Counter):
    """requests.request with a pause per site, one try, and a name that says nothing about who is asking."""
    real, last = requests.request, {}

    def request(method, url, **kw):
        host = urlsplit(url).hostname
        time.sleep(max(0.0, last.get(host, -1e9) + PAUSE.get(host, 1) - time.monotonic()))
        sent[host] += 1
        print(f"  request {sum(sent.values())}: {host}", flush=True)
        again = "I stopped there. What arrived is kept, so the same command continues later."
        try:
            r = real(method, url, **{**kw, "headers": {"User-Agent": "county-map-data/1.0"}})
            r.raise_for_status()
        except requests.RequestException as e:
            raise Stopped(f"{host} refused or failed: {e}\n{again}") from e
        finally:
            last[host] = time.monotonic()
        # Overpass answers "200 OK" with part of the data when it runs out of time or memory; caching that would hide the gap.
        if not r.content.lstrip().startswith(b"{") or b"runtime error" in r.content[-400:]:
            raise Stopped(f"{host} sent an incomplete answer.\n{again}")
        return r
    return request


def road_tiles(box, largest=0.75):
    """OSM roads for a box in as few requests as is reasonable, one cache file each, so a stop halfway keeps the finished ones."""
    fetch, (w, s, e, n) = inventory.osm_roads, box
    cuts = lambda a, b: np.linspace(a, b, math.ceil((b - a) / largest - 1e-9) + 1).round(3).tolist()

    def lines(_bbox):
        seen = {}
        for y0, y1 in pairwise(cuts(s, n)):
            for x0, x1 in pairwise(cuts(w, e)):
                for lit, pts in fetch([x0, y0, x1, y1], tile_deg=2 * largest)["lines"]:   # larger than the tile, so it is one request
                    seen[tuple(map(tuple, pts))] = [lit, pts]   # a road across an edge comes whole with both tiles
        return {"lines": list(seen.values())}
    return lines


# ---------------------------------------------------------------- the county's grids, lights and sky

def region_for(fips, geom, reach_km):
    """(region, box): the grids of counties/region for one county, reaching far enough for all light that counts."""
    w, s, e, n = geom.bounds
    lo, hi = (lambda v: math.floor(v * 20) / 20), (lambda v: math.ceil(v * 20) / 20)   # 0.05 degrees is whole cells on both grids
    box = [lo(w), lo(s), hi(e), hi(n)]
    dy = hi(reach_km / KM_PER_DEG_LAT)
    dx = hi(reach_km / KM_PER_DEG_LAT / math.cos(math.radians(n)))
    g = lambda px, py, res: {"west": box[0] - px, "south": box[1] - py, "east": box[2] + px, "north": box[3] + py, "res_deg": res}
    return {"model_counties": [fips], "grids": {"module_a": g(0.05, 0.05, 1 / 240), "region": g(dx, dy, 1 / 120)}}, box


def read_lights(path: Path):
    """(points, counts by the file's own place names, notes). GeoJSON gives points; the CSV template gives counts."""
    if path.suffix.lower() == ".csv":
        with swapped((light_inventory, "place_of", str)):   # it knows only Levy's towns; keep the owner's words, area_of matches them
            rows, problems = light_inventory.read([path])
        named = Counter()
        for r in rows:
            named[r["place"]] += r["n"]
        return [], named, [f"{where}: {why}" for where, why in problems]
    feats = json.loads(path.read_text(encoding="utf-8-sig"))["features"]
    xy = [f["geometry"]["coordinates"][:2] for f in feats if (f.get("geometry") or {}).get("type") == "Point"]
    if any(abs(x) > 180 or abs(y) > 90 for x, y in xy):
        raise SystemExit(f"{path.name} is not in longitude and latitude. Export it again as WGS 84 (EPSG:4326).")
    kept, merged = inventory.dedup([{"lon": x, "lat": y, "confidence": 0.9} for x, y in xy])
    notes = [f"{len(feats) - len(xy):,} features are not single points; left out"] if len(xy) < len(feats) else []
    return kept, Counter(), notes + ([f"{merged:,} points within 5 m of another; counted once"] if merged else [])


def area_of(words, towns, county):
    """The town an owner's place name means, OUTSIDE, or None. 'Okeechobee County' is not the city of Okeechobee."""
    low = words.lower()
    rest = low.replace(f"{county.lower()} county", "")
    hit = [t for t in towns if re.search(rf"\b{re.escape(t.lower())}\b", rest)]
    if "unincorporated" in low or (not hit and rest != low):
        return OUTSIDE
    return max(hit, key=len) if hit else None


def estimate(ctx, mask, rates):
    urban, rural = build.hu_split(ctx, mask)
    return rates["urban_per_hu"] * urban + rates["rural_per_hu"] * rural


def draft(fips, name, a15, ctx, lights, source):
    """(manifest, points to place, notes). The fallback stocks, with a list in place of the estimate wherever it looks complete."""
    points, named, notes = lights[0], lights[1], list(lights[2])
    county = ctx["county15"][fips]
    towns = {n: m for n in ctx["fl_places"] if (m := build.place_mask(a15, ctx, [n]) & county).any()}
    cells = {**towns, OUTSIDE: county & ~ctx["places15"]}
    listed = Counter()
    if points:
        at = accumulate_points(a15, [q["lon"] for q in points], [q["lat"] for q in points])
        listed.update({k: int(at[m].sum()) for k, m in cells.items()})
        if listed.total() < len(points):
            notes.append(f"{len(points) - listed.total():,} points are outside the county; left out")
    for words, n in named.items():
        k = area_of(words, towns, name)
        if k:
            listed[k] += n
        else:
            notes.append(f"{n:,} lights listed for '{words or 'no place'}', which is not a town in this county; left out")
    est = {k: estimate(ctx, m, ctx["public_rates"]) for k, m in cells.items()}
    use = [k for k in cells if listed[k] and listed[k] >= ENOUGH * est[k]]
    for k in cells:
        if listed[k]:
            notes.append(f"{k}: {listed[k]:,} listed, {est[k]:,.0f} estimated; " + ("used the list" if k in use else "kept the estimate, because the list looks partial"))

    stocks = {s["id"]: s for s in load_county(TEMPLATE)["stocks"]}
    town, rural = stocks["municipal"], stocks["utility"]
    head, used = {}, [k for k in use if k != OUTSIDE]
    if points and use:
        r, c = a15.index([q["lon"] for q in points], [q["lat"] for q in points])
        ok = np.logical_or.reduce([cells[k] for k in use])
        points = [q for q, i, j in zip(points, r, c) if i >= 0 and ok[i, j]]
        # "socrata" is the build's name for its one list of surveyed points; for this county that list is the file.
        head["listed_points"] = {**town, "owners": {source: "surveyed"}, "n": "surveyed", "confidence": 0.9, "placement": {"surveyed_points": "socrata"}}
    elif use:
        why = {"n_provenance": f"listed in {source}", "confidence": 0.7}   # my judgment: a count, so better than 0.5, but no positions
        if used:
            split = {k: listed[k] for k in used}
            head["listed_in_towns"] = {**town, **why, "owners": {source: sum(split.values())}, "n": sum(split.values()),
                                       "placement": {"roads_in_places": used, "split_by_place": split}}
        if OUTSIDE in use:
            head["listed_outside_towns"] = {**rural, **why, "owners": {source: listed[OUTSIDE]}, "n": listed[OUTSIDE]}
    if used:
        town["placement"] = {"roads_in_places": [k for k in towns if k not in used]}
    if not (town["placement"]["roads_in_places"] and towns):
        del stocks["municipal"]
    if OUTSIDE in use:
        del stocks["utility"]
    if not (ctx["sports15"] * county).any():
        del stocks["sports"]   # the build stops on a stock with nowhere to stand
        notes.append("OpenStreetMap has no sports venue here, so sports lights are left out")
    return {"fips": fips, "name": name, "package_version": "0.1.0-onboarding",
            "stocks": [{**s, "id": k} for k, s in {**head, **stocks}.items()],
            "ordinance_seed": None, "trend_seed": None, "sites": []}, points, notes


def shipped():
    e = json.loads((DATA / "engine.json").read_text(encoding="utf-8"))
    f = e["files"]["baseline_a15"]
    return e, lambda: decode_log16(read_codes(DATA / f["file"], f["shape"])[0], f["lo"], f["hi"])


def outside_per_home(e, seed):
    """Lights per home beyond the county: Alachua's, the rule the shipped build uses beyond its own counties."""
    alachua = [s for c in e["components"] for s in c["stocks"] if s["county"] == "12001"]
    homes = sum(s["n"] for s in alachua if s["kind"] == "private_residential") / p(seed, "private_fixtures_per_hu_blended")
    return sum(s["n"] for s in alachua) / homes


def sky(e, seed, grids, ctx, stocks):
    """(county light, outside light): zenith glow in cd/m2 on the 15" grid, late at night, with the shipped kernels and scale."""
    a15, _, rg, _ = grids
    ulor, alb, factors = {u: p(seed, f"ulor_u{u}") for u in range(6)}, p(seed, "albedo_effective_v2"), e["physics"]["spectral_factors"]
    late = (p(seed, "sqm_window_start"), p(seed, "sqm_window_end"))
    beyond = ~np.logical_or.reduce(list(ctx["county30"].values()))
    mix = next(c for c in e["components"] if c["id"] == "external")["stocks"]   # dusk-to-dawn lights and ballfields, each with its hours
    each = outside_per_home(e, seed) * float((ctx["hu30"] * beyond).sum()) / sum(s["n"] for s in mix)
    far = [{**s, "n": s["n"] * each} for s in mix]
    where = ctx["w30"] * beyond / (ctx["w30"] * beyond).sum()
    flux = lambda s, t: effective_flux(s, t, "V", ulor, alb, factors) * build.on_fraction(s["hours"], late)
    near_l = far_l = 0.0
    for t in TERMS:
        k = e["physics"]["kernel_fits"][t]
        fit = garstang.KernelFit(t, tuple(k["coeffs"]), k["d_min_km"], k["d_max_km"], k["max_rel_error"])
        src = sum(flux(s, t) * s["field"] for s in stocks)
        near_l = near_l + np.maximum(convolve(src, garstang.kernel_image(fit, a15.dx_km, a15.dy_km)), 0)
        glow = np.maximum(convolve(where, garstang.kernel_image(fit, rg.dx_km, rg.dy_km)), 0) * sum(flux(s, t) for s in far)
        far_l = far_l + sample_bilinear(rg, glow, *np.meshgrid(a15.lons(), a15.lats()))
    return e["anchor"]["alpha"] * near_l, e["anchor"]["alpha"] * far_l


def model(e, seed, region, satellite, manifest_of, rates=None):
    """Run the shipped placement and light steps for region["model_counties"]. manifest_of(a15, ctx) gives {fips: manifest}."""
    grids = a15, _, rg, _ = build.make_grids(region)
    counties = tuple(region["model_counties"])
    s15, s30 = (s[2024] for s in viirs_mode.stacks(a15, rg)[:2]) if satellite else (None, None)
    with swapped((build, "COUNTY_FIPS", counties), (build, "load_region", lambda: region)):
        ctx = build.placement_context(a15, rg, s15, s30)
        ctx["public_rates"] = rates(a15, ctx) if rates else e["public_rates"]
        manifests = manifest_of(a15, ctx)
        with swapped((build, "load_county", manifests.get)):
            stocks = build.build_stocks(a15, ctx, seed)
    return grids, ctx, stocks, *sky(e, seed, grids, ctx, stocks)


# ---------------------------------------------------------------- what the numbers rest on

def derived(fips, manifest, a15, ctx, stocks, seed):
    """One row per light stock: how many, how sure, and from what."""
    rates, homes = ctx["public_rates"], float((ctx["hu15"] * ctx["county15"][fips]).sum())
    venues = sum(1 for v in ctx["sports"] if (rc := a15.index(v["lon"], v["lat"]))[0] >= 0 and ctx["county15"][fips][rc])
    rows = []
    for sd, s in zip(manifest["stocks"], stocks):
        n = sd["n"]
        if n == "derived_public":
            u, r = build.hu_split(ctx, build.stock_mask(a15, ctx, sd, fips))
            # The connector's "urban" is a block group that is urban throughout; the many mixed ones get the rural rate.
            how = (f"{rates['urban_per_hu']:.3f} x {u:,.0f} homes in all-urban block groups + {rates['rural_per_hu']:.3f} x {r:,.0f} other homes; "
                   "rates solved from estimated totals for Alachua and Levy")
        elif n == "surveyed":
            how = "points in the light layer"
        else:
            how = {"census_housing": f"{homes:,.0f} homes x {p(seed, 'private_fixtures_per_hu_blended')} lights per home (Alachua's mix of homes)",
                   "commercial_flux": f"as much light as all homes together, at {p(seed, 'commercial_fixture_lm'):,} lumens each (Gainesville study)",
                   "osm_sports": f"{venues:,} OpenStreetMap venues x lights per venue x chance of being lit",
                   }.get(n, sd.get("n_provenance", "typed into this manifest"))
        rows.append({"stock": sd["id"], "lights": round(s["n"]), "basis": "listed" if n == "surveyed" or not isinstance(n, str) else "modeled",
                     "confidence": s["confidence"], "from": how})
    return rows


def places(manifest, a15, ctx, fips, mag, share):
    """Sky at the manifest's own sites, each town's Census point, and the darkest cell of the county."""
    at = [(s["name"], s["lon"], s["lat"]) for s in manifest["sites"]]
    for n, f in sorted(ctx["fl_places"].items(), key=lambda x: -(x[1]["properties"]["POP100"] or 0)):
        at.append((n, float(f["properties"]["INTPTLON"]), float(f["properties"]["INTPTLAT"])))
    county = ctx["county15"][fips]
    r, c = np.unravel_index(np.argmax(np.where(county, mag, 0)), mag.shape)
    at.append((f"Darkest cell in the model ({a15.lats()[r]:.2f}, {a15.lons()[c]:.2f})", a15.lons()[c], a15.lats()[r]))
    cells = [(n, x, y, a15.index(x, y)) for n, x, y in at]
    return [{"name": n, "lon": round(float(x), 4), "lat": round(float(y), 4), "mag": round(float(mag[rc]), 2), "from_outside": round(float(share[rc]), 2)}
            for n, x, y, rc in cells if rc[0] >= 0 and county[rc]]


# ---------------------------------------------------------------- preview

SKY_STOPS = [(22.0, (5, 7, 13)), (21.7, (16, 24, 56)), (21.2, (36, 42, 110)), (20.5, (92, 52, 150)), (19.8, (170, 70, 140)),
             (19.2, (232, 120, 80)), (18.6, (250, 190, 90)), (17.8, (255, 245, 215))]   # the app's ramp (web/src/engine/colors.ts)


def png(rgb: np.ndarray) -> bytes:
    """Written by hand because the pipeline has no imaging library (ADR 0005)."""
    h, w, _ = rgb.shape
    part = lambda kind, d: struct.pack(">I", len(d)) + kind + d + struct.pack(">I", zlib.crc32(kind + d))
    rows = np.insert(rgb.astype(np.uint8).reshape(h, w * 3), 0, 0, axis=1).tobytes()
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + part(b"IDAT", zlib.compress(rows, 9)) + part(b"IEND", b"")


def sky_map(a15, mag, geom, labels):
    """SVG: the sky picture, the county line (dimmed outside, where only distant light is modeled) and place names."""
    m, col = [s[0] for s in SKY_STOPS][::-1], np.array([s[1] for s in SKY_STOPS][::-1], dtype=float)
    rgb = np.stack([np.interp(mag, m, col[:, i]) for i in range(3)], axis=-1).round()
    k = 640 / (a15.nx * a15.dx_km)
    W, H = 640, a15.ny * a15.dy_km * k
    X, Y = (lambda x: (x - a15.west) / a15.res * a15.dx_km * k), (lambda y: (a15.north - y) / a15.res * a15.dy_km * k)
    line = "".join("M" + "L".join(f"{X(x):.1f},{Y(y):.1f}" for x, y in g.exterior.coords) + "Z" for g in getattr(geom, "geoms", [geom]))
    out = [f'<svg viewBox="0 0 {W} {H + 46:.0f}" role="img" aria-label="Map of modeled night sky brightness"><image width="{W}" height="{H:.1f}" preserveAspectRatio="none" '
           f'href="data:image/png;base64,{base64.b64encode(png(rgb)).decode()}"/>',
           f'<path d="M0,0H{W}V{H:.1f}H0Z{line}" fill="#0b0e16" fill-opacity=".6" fill-rule="evenodd"/><path d="{line}" fill="none" stroke="#fff" stroke-width="1.5"/>']
    taken = []
    for name, x, y in labels:
        x, y = X(x), Y(y)
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.5" fill="#fff"/>')
        if all(abs(y - b) > 13 or abs(x - a) > 95 for a, b in taken):   # biggest place first; a name that would overlap is dropped
            dx, anchor = (-6, "end") if x > W - 110 else (6, "start")
            out.append(f'<text x="{x + dx:.1f}" y="{y + 4:.1f}" text-anchor="{anchor}">{html.escape(name)}</text>')
            taken.append((x, y))
    for i, (v, c) in enumerate(reversed(SKY_STOPS)):
        out.append(f'<rect x="{i * 80}" y="{H + 8:.0f}" width="80" height="14" fill="rgb{c}"/><text class="k" x="{i * 80 + 40}" y="{H + 38:.0f}" text-anchor="middle">{v}</text>')
    return "".join(out) + "</svg>"


CSS = """body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1a1d24;background:#fff}h1{line-height:1.2}
table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{text-align:left;vertical-align:top;padding:.35rem .6rem .35rem 0;border-bottom:1px solid #d5d8df}
td.n,th.n{text-align:right}td.n{white-space:nowrap}.warn{background:#fff3cd;border-left:4px solid #b7791f;padding:.7rem 1rem}svg{width:100%;height:auto}
svg text{font:12px system-ui,sans-serif;fill:#fff;paint-order:stroke;stroke:#000;stroke-width:2.5px}svg text.k{fill:#1a1d24;stroke:none}code{background:#eef0f4;padding:.1rem .3rem}"""


def table(head, rows, right=()):
    cell = lambda tag, i, v: f'<{tag}{" class=n" if i in right else ""}>{html.escape(str(v))}</{tag}>'
    line = lambda tag, r: "<tr>" + "".join(cell(tag, i, v) for i, v in enumerate(r)) + "</tr>"
    return "<table>" + line("th", head) + "".join(line("td", r) for r in rows) + "</table>"


def report(name, fips, svg, facts, spots, notes, satellite, tested):
    """The preview page: one file, no scripts, no outside links to load."""
    nat, li = facts["natural"], lambda items: "<ul>" + "".join(f"<li>{html.escape(i)}</li>" for i in items) + "</ul>"
    times = lambda m: f"{10 ** (0.4 * (nat - m)):.1f}"
    lights, listed = facts["lights"], any(r["basis"] == "listed" for r in facts["lights"])
    measured = [f"{facts['homes_census']:,} homes (Census 2020), {facts['urban_share']:.0%} of them in block groups that are urban throughout. Mixed ones get the lower rural rate",
                f"{facts['roads']:,} road segments from OpenStreetMap in and around the county; {facts['roads_lit']:,} are tagged as lit"]
    measured += ["The streetlights in your layer, where the table says \"listed\""] * listed
    measured += ["Night light seen by the VIIRS satellite, 2024. It places private light and light from outside the county"] * satellite
    modeled = ["Every light count marked \"modeled\"", "Lamp types and shielding: the mix assumed for the app's other counties, not this county's",
               "Light from outside the county: Alachua's lights per home, applied to every home within about 100 km",
               "The sky itself, for a clear, moonless night between 1 and 4 am"]
    missing = ([] if satellite else ["Satellite radiance (VIIRS). Census homes place the private light instead"]) + ([] if listed else ["A streetlight layer for this county"]) + [
        "Who owns the streetlights, and what they pay", "Any sky-quality reading in this county", "The county's lighting rules", "Growth, land prices and observatory siting. This preview does not cover them"]
    fetch = "" if satellite else (f"<h2>To add the satellite data</h2><p>This needs your own Google Earth Engine sign-in, so this run did not try. Sign in once with "
        f"<code>earthengine authenticate</code>, then run:</p><p><code>.venv/Scripts/python -m pipeline.onboard {fips} --viirs --ee-project &lt;your project&gt;</code></p>")
    return (f"<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content='width=device-width'><title>{html.escape(name)} County: preview</title><style>{CSS}</style>"
        f"<h1>{html.escape(name)} County: first look at the night sky</h1><p>Preview made {datetime.date.today()} by <code>pipeline.onboard</code>. Not part of the app.</p>"
        f"<p class=warn><strong>{OWN_SITES if tested else UNTESTED}</strong></p>" + tested +
        f"<h2>The modeled sky</h2>{svg}<p>Sky brightness overhead in mag/arcsec². Higher is darker; {nat:g} is a natural sky. Outside the county line only distant light is modeled, so read nothing there.</p>"
        + table(["Place", "Sky", "Times a natural sky", "Bortle label", "Light from outside the county"],
                [[s["name"], f"{s['mag']:.2f}", times(s["mag"]), facts["bortle"](s["mag"]), f"{s['from_outside']:.0%}"] for s in spots], (1, 2, 3, 4))
        + "<p>Town values are at each town's Census map point, which is not always downtown. The darkest cell can be open water.</p><h2>The lights</h2>"
        + table(["Lights", "Count", "Basis", "Confidence (0 to 1)", "Where the number comes from"],
                [[r["stock"].replace("_", " "), f"{r['lights']:,}", r["basis"], r["confidence"], r["from"]] for r in lights], (1, 3))
        + ("<h2>Notes from this run</h2>" + li(notes) if notes else "") + "<h2>Measured</h2>" + li(measured) + "<h2>Modeled</h2>" + li(modeled) + "<h2>Missing</h2>" + li(missing) + fetch
        + "<p>Sources: U.S. Census Bureau TIGERweb (2020); © OpenStreetMap contributors (ODbL)" + ("; NASA Black Marble VNP46A2" if satellite else "") + ".</p></html>")


# ---------------------------------------------------------------- the two jobs

def check_fallback(fips, e, seed, manifest_of):
    """Rebuild a county the app has from the fallback, and set it beside the shipped values."""
    region = {**load_region(), "model_counties": [fips]}
    known, other = e["public_rates"]["reference_public_fixtures"], next(f for f in e["public_rates"]["reference_counties"] if f != fips)

    def held_out(a15, ctx):   # the shared rates were solved from this county's own total, so only the other county's can test them
        one = known[other] / sum(build.hu_split(ctx, R.polygon_mask(a15, [ctx["county_feats"][other]["geometry"]])))
        return {"urban_per_hu": one, "rural_per_hu": one}
    ship, nat, rows, first = shipped()[1](), p(seed, "natural_zenith_mag"), [], None
    a15, _, rg, _ = build.make_grids(region)
    runs = [("Shared rates, homes place the light", False, None), ("Rate from the other county only, homes place the light", False, held_out)]
    if viirs_mode.available(a15, rg):
        runs.insert(1, ("Shared rates, satellite places the light", True, None))
    for label, satellite, rates in runs:
        out = model(e, seed, region, satellite, manifest_of, rates)
        first = first or out
        d = (bortle.total_mag(out[3] + out[4], nat) - bortle.total_mag(ship, nat))
        inside = d[out[1]["county15"][fips]]
        diff = lambda v: f"{round(float(v), 2) + 0.0:+.2f}"   # + 0.0 turns -0.0 into 0.0
        rows.append({"run": label, "lights": round(sum(s["n"] for s in out[2] if s["kind"] in ("municipal", "utility"))),
                     "sky": {"County, median cell": diff(np.median(inside)), "County, middle 90% of cells": f"{diff(np.quantile(inside, .05))} to {diff(np.quantile(inside, .95))}",
                             **{s["name"]: diff(d[a15.index(s["lon"], s["lat"])]) for s in e["sites"] if s["county"] == fips}}})
    return first, rows, known[fips]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("fips", help="Florida county FIPS code, e.g. 12069")
    ap.add_argument("--lights", type=Path, help="streetlight points (.geojson) or the lighting-data-request template (.csv)")
    ap.add_argument("--viirs", action="store_true", help="fetch satellite radiance first (your own Earth Engine sign-in)")
    ap.add_argument("--ee-project")
    a = ap.parse_args(argv)
    start, sent, (e, _), seed = time.monotonic(), Counter(), shipped(), load_seed()
    with swapped((requests, "request", polite(sent))):
        run(a, e, seed)
    print(f"Took {time.monotonic() - start:.0f} s. Requests: " + (", ".join(f"{h} {n}" for h, n in sent.items()) or "none, all cached"))


def run(a, e, seed):
    feats = {f["properties"]["GEOID"]: f for f in census.state_counties("12")["features"]}
    if a.fips not in feats:
        raise SystemExit(f"{a.fips} is not a Florida county FIPS code (12001 to 12133).")
    name, geom = feats[a.fips]["properties"]["BASENAME"], shape(feats[a.fips]["geometry"])
    have, testing = load_region(), a.fips in e["public_rates"]["reference_counties"]
    if a.fips in have["model_counties"] and not testing:
        raise SystemExit(f"{name} County is already in the app, with these same fallback rates.")
    home = common.RAW / "onboarding" / a.fips
    home.mkdir(parents=True, exist_ok=True)
    path, saved = ONBOARDING / a.fips / "manifest.yaml", home / "lights.json"
    edited = path.exists() and not testing
    if a.lights and edited:
        raise SystemExit(f"{path} exists and may hold edits. Move it away to start again from a light layer.")
    lights, notes = read_lights(a.lights) if a.lights else ([], Counter(), []), []
    points, head = [], {}

    def manifest_of(a15, ctx):
        nonlocal notes, points
        if edited:
            head["text"] = path.read_text(encoding="utf-8").split(MARK)[0]
            if any(s["n"] == "surveyed" for s in yaml.safe_load(head["text"])["stocks"]):
                if not saved.exists():
                    raise SystemExit(f"{path} places lights at points, but the points are not on this computer. Move it away and run again with --lights.")
                points = json.loads(saved.read_text(encoding="utf-8"))
        else:
            m, points, notes = draft(a.fips, name, a15, ctx, lights, a.lights.name if a.lights else "")
            head["text"] = (f"# County data package manifest: {name} ({a.fips}). Data only, never code. Draft by pipeline.onboard, {datetime.date.today()}.\n"
                f"# Not in the app: see docs/onboarding-a-county.md. {UNTESTED}\n# Stocks follow counties/{TEMPLATE}/manifest.yaml, a county with no inventory. Lamp types and shielding are assumptions.\n"
                + dump(m))
            if points:
                saved.write_text(json.dumps(points), encoding="utf-8")   # stays in data_raw/: an owner's list may not be ours to publish
        ctx["socrata"] = points
        return {a.fips: yaml.safe_load(head["text"])}

    if testing:
        (grids, ctx, stocks, near, far), rows, known = check_fallback(a.fips, e, seed, manifest_of)
        satellite = False
        tested = (f"<h2>How good is the fallback here?</h2><p>The app already has {name} County, so this run compares the fallback with the shipped values. "
            f"The shared rates were solved from this county's own total ({known:,} public lights, itself an estimate, not a count), so they return that total by design. "
            "The last column is the fair test: it uses only the other county's rate.</p>"
            + table(["Against the shipped map"] + [r["run"] for r in rows],
                    [["Public lights"] + [f"{r['lights']:,}" for r in rows]] + [[k] + [r["sky"][k] for r in rows] for k in rows[0]["sky"]], range(1, 9))
            + "<p>Sky changes are in mag/arcsec². Plus means the fallback is darker than the shipped map, minus means brighter.</p>")
        for r in rows:
            print(f"{r['run']}: {r['lights']:,} public lights ({known:,} in the app); sky, mag/arcsec2: " + ", ".join(f"{k} {v}" for k, v in r["sky"].items()))
    else:
        region, box = region_for(a.fips, geom, p(seed, "cutoff_radius_km"))
        # The connectors name some cache files without the area (and radiance by grid size), so in the shared folder they would
        # hand this county north-central Florida's data. Each county gets its own.
        with swapped((common, "RAW", home), (inventory, "osm_roads", road_tiles(box)), (inventory, "socrata_gainesville", list)):
            a15, _, rg, _ = build.make_grids(region)
            if a.viirs:
                for g in (a15, rg):
                    viirs_gee.annual_medians(g, project=a.ee_project)
            satellite, tested = viirs_mode.available(a15, rg), ""
            grids, ctx, stocks, near, far = model(e, seed, region, satellite, manifest_of)

    a15, county, nat = grids[0], ctx["county15"][a.fips], p(seed, "natural_zenith_mag")
    manifest = yaml.safe_load(head["text"])
    mag, share = bortle.total_mag(near + far, nat), far / (near + far)
    urban, rural = build.hu_split(ctx, county)
    lights_, spots = derived(a.fips, manifest, a15, ctx, stocks, seed), places(manifest, a15, ctx, a.fips, mag, share)
    bands = [(int(r["bortle"]), float(r["min_mag"]) if r["min_mag"] else None) for r in seed["bortle"]]
    facts = {"natural": nat, "homes_census": ctx["county_feats"][a.fips]["properties"]["HU100"], "homes_on_map": round(urban + rural), "urban_share": urban / (urban + rural),
             "roads": ctx["osm_road_segments"], "roads_lit": ctx["osm_lit_segments"], "lights": lights_, "bortle": lambda m: bortle.bortle_class(m, bands)}
    record = {"inputs": {"homes": {"census_2020": facts["homes_census"], "on_the_map_grid": facts["homes_on_map"], "share_in_all_urban_block_groups": round(facts["urban_share"], 3)},
                         "private_light_placed_by": "VIIRS 2024 radiance" if satellite else "Census 2020 homes (seed mode; VIIRS not loaded)",
                         "brightness_scale": {"value": round(e["anchor"]["alpha"], 4), "from": "ten sites in Alachua and Levy; not tested in this county"}},
              "derived": lights_, "preview_sky": spots}
    if not testing:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(head["text"] + MARK + dump(record), encoding="utf-8")
    labels = [(s["name"], s["lon"], s["lat"]) for s in spots[:-1]]   # the last is the darkest cell, not a place
    page = home / "report.html"
    page.write_text(report(name, a.fips, sky_map(a15, mag, geom, labels), facts, spots, notes, satellite, tested), encoding="utf-8")

    print(f"\n{name} County ({a.fips})")
    for r in lights_:
        print(f"  {r['stock']:<20} {r['lights']:>9,}  {r['basis']:<8} confidence {r['confidence']}  {r['from']}")
    for s in spots:
        print(f"  sky {s['mag']:.2f}  {s['name']} ({s['from_outside']:.0%} of the artificial light comes from outside the county)")
    for n in notes:
        print(f"  note: {n}")
    print(OWN_SITES if testing else UNTESTED)
    if not satellite and not testing:
        print("No satellite radiance is cached for this county, so Census homes place the private light (seed mode). To fetch it, with your own Earth Engine sign-in:\n"
              f"  .venv/Scripts/python -m pipeline.onboard {a.fips} --viirs --ee-project <your project>")
    print(*([] if testing else [f"Wrote {path}"]), f"Wrote {page}", sep="\n")


if __name__ == "__main__":
    main()
