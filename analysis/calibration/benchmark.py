"""Would one local correction make the model match sky meters better, at places and on nights it was not fitted to? (JAY-36)

    python -m analysis.calibration.benchmark data_private/sqm/my-readings.csv [more.csv ...]

The rules below were fixed before any reading existed: docs/observing/calibration-plan.md says what they are, docs/adr/0021 why. Change
them only with a dated note in the plan. Files are checked by ingest/sqm.py. With too little data the answer is "insufficient data",
the reasons, no fitted number and exit code 2. Nothing here changes the app, engine.json or the "uncalibrated" badge.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import NamedTuple

import numpy as np
from scipy.sparse.csgraph import connected_components
from scipy.spatial.distance import cdist

from engine.bortle import mag_from_luminance
from engine.grid import KM_PER_DEG_LAT, Grid, sample_bilinear
from ingest import sqm
from pipeline.baseline import DATA, digest
from pipeline.encode import decode_log16, read_codes

PLAN = "2026-12-22"                             # date of the plan these rules come from
COUNTIES = {"12001": "Alachua", "12075": "Levy"}
LINK_KM = 2.0                                   # stations closer than this share a sky, so they are one place
MIN_NIGHTS, MIN_PLACES = 3, 5                   # nights per place; places per county, and places behind every fit
GATE_RMSE, GATE_R2 = 0.25, 0.85                 # the design document's v3 standard
SCALES = np.geomspace(0.1, 10, 2001)            # steps of 0.2%
RESAMPLES, SEED = 10_000, 36
SHORT, NONE, SOME, GATE = "insufficient data", "no held-out improvement", "improves, but misses the gate", "meets the gate, needs scientific review"


class Model(NamedTuple):
    grid: Grid
    light: np.ndarray           # artificial sky light, cd/m2
    natural: float
    county: np.ndarray          # county code per cell, "" elsewhere


def load_model(data: Path = DATA) -> Model:
    """The shipped sky as it stands. From engine.json this takes the grid, the file layout and the natural sky, and nothing else."""
    e = json.loads((data / "engine.json").read_text(encoding="utf-8"))
    g, m, c = e["grids"]["a15"], e["files"]["baseline_a15"], e["files"]["county_a15"]
    codes = np.frombuffer((data / c["file"]).read_bytes(), np.int8).reshape(c["shape"])
    return Model(Grid(g["west"], g["south"], g["res_deg"], g["nx"], g["ny"]),
                 decode_log16(read_codes(data / m["file"], m["shape"]), m["lo"], m["hi"])[0], e["physics"]["L_nat"], np.array([*c["values"], ""])[codes])


def lunation(night: str) -> int:
    """Number of the new moon nearest to a night. The Moon is up all night at full moon, so no dark run is ever cut in two."""
    return round(((dt.date.fromisoformat(night) - dt.date(2000, 1, 6)).days + 0.5) / 29.530589)


def gather(readings: list[dict], model: Model) -> tuple[list[dict], Counter]:
    """Places with enough nights, brightest first, each with one (lunation, reading, modeled light) per night. Also counts what was left out."""
    left = Counter()
    ok = [o for o in readings if o["in_window"]]
    left["readings outside 1 to 4 am"] = len(readings) - len(ok)
    if not ok:
        return [], left
    lonlat = np.array([[o["lon"], o["lat"]] for o in ok])
    spots, spot = np.unique(lonlat, axis=0, return_inverse=True)
    km = spots * KM_PER_DEG_LAT * [math.cos(math.radians(model.grid.lat0)), 1]
    of = connected_components(cdist(km, km) <= LINK_KM)[1][spot]
    light = sample_bilinear(model.grid, model.light, *lonlat.T)
    places = []
    for k in np.unique(of):
        i = np.flatnonzero(of == k)
        r, c = model.grid.index(*np.median(lonlat[i], axis=0))
        county = COUNTIES.get(model.county[r, c] if r >= 0 else "")
        nights = defaultdict(list)
        for j in i:
            nights[ok[j]["night"]].append((ok[j]["reading"], light[j]))
        if not county:
            left["places outside Alachua and Levy"] += 1
        elif len(nights) < MIN_NIGHTS:
            left[f"places with fewer than {MIN_NIGHTS} nights"] += 1
        else:
            named = all(ok[j]["reuse"] != "private" and ok[j]["location_public"] != "no" for j in i)
            names = {re.sub(r"[\s|<>\[\]]+", " ", ok[j]["station"]) for j in i}
            places.append({"county": county, "named": named, "name": ", ".join(sorted(names)),
                           "nights": [(lunation(n), *np.median(v, axis=0)) for n, v in sorted(nights.items())]})
    places.sort(key=lambda p: -np.mean([n[2] for n in p["nights"]]))
    for k, p in enumerate([p for p in places if not p["named"]]):
        p["name"] = f"Place {chr(65 + k % 26) * (k // 26 + 1)}"
    return places, left


def folds(place: np.ndarray, lun: np.ndarray):
    """(train, test) masks. Each test group is one place in one half of the dark-moon periods; its fit sees neither."""
    for k in np.unique(place):
        for half in (0, 1):
            test = (place == k) & (lun % 2 == half)
            if test.any():
                yield (place != k) & (lun % 2 != half), test


def per_place(place: np.ndarray) -> np.ndarray:
    """Weights that give every place one vote, so a logger left out for a season does not outvote the rest."""
    return 1 / np.bincount(place)[place]


def fit(light, obs, place, natural) -> float:
    """The candidate: one factor on the artificial light, least squares on magnitudes."""
    miss = mag_from_luminance(SCALES[:, None] * light + natural) - obs
    return float(SCALES[np.argmin((per_place(place) * miss**2).sum(axis=1))])


def shortfall(places: list[dict], place, lun) -> list[str]:
    """Why there is too little data, in plain words; empty if there is enough."""
    why = []
    for c in COUNTIES.values():
        n = sum(p["county"] == c for p in places)
        if n < MIN_PLACES:
            why.append(f"{c} County has {n} place{'s' * (n != 1)} with at least {MIN_NIGHTS} nights; {MIN_PLACES} are needed.")
    if places:
        n = min(len(np.unique(place[train])) for train, _ in folds(place, lun))
        if n < MIN_PLACES:
            why.append(f"One of the fits would rest on {n} place{'s' * (n != 1)}; {MIN_PLACES} are needed. Alternate dark-moon periods are held out in turn, "
                       "so more places need readings from two dark-moon periods in a row.")
    return why


def score(miss, w=None) -> dict:
    """Miss = model minus reading: a positive bias means the model is darker than the meter."""
    return {"bias": float(np.average(miss, weights=w)), "mae": float(np.average(np.abs(miss), weights=w)), "rmse": math.sqrt(np.average(miss**2, weights=w))}


def evaluate(places: list[dict], natural: float) -> dict:
    place = np.repeat(np.arange(len(places)), [len(p["nights"]) for p in places])
    lun, obs, light = np.array([n for p in places for n in p["nights"]]).reshape(-1, 3).T
    why = shortfall(places, place, lun)
    if why:
        return {"status": SHORT, "reasons": why}
    current = mag_from_luminance(light + natural) - obs
    candidate, scales = np.empty_like(obs), []
    for train, test in folds(place, lun):
        scales.append(fit(light[train], obs[train], place[train], natural))
        candidate[test] = mag_from_luminance(scales[-1] * light[test] + natural) - obs[test]
    w = per_place(place)
    both = {"current": current, "candidate": candidate}
    spread = np.average((obs - np.average(obs, weights=w)) ** 2, weights=w)
    overall = {k: score(v, w) | {"r2": 1 - float(np.average(v**2, weights=w) / spread)} for k, v in both.items()}
    # Resample whole places: nights at one place share its errors, so they are not separate evidence.
    sq = {k: np.bincount(place, w * v**2) for k, v in both.items()}
    pick = np.random.default_rng(SEED).integers(len(places), size=(RESAMPLES, len(places)))
    lo, hi = np.quantile(np.sqrt(sq["candidate"][pick].mean(axis=1)) - np.sqrt(sq["current"][pick].mean(axis=1)), [0.025, 0.975])
    passes = {k: s["rmse"] <= GATE_RMSE and s["r2"] >= GATE_R2 for k, s in overall.items()}
    # R2 only overall: the model gives a place one value, so against that place's own mean R2 could never be above zero. Rounded, because
    # the exact difference between the two models would give a private place's cell away on the public map.
    rounded = lambda v: (np.round(v, 2) + 0.0).tolist()
    rows = [{"name": p["name"], "county": p["county"] if p["named"] else None, "place_nights": len(p["nights"]),
             **{n: {m: rounded(x) for m, x in score(v[place == k]).items()} | {"nights": rounded(v[place == k])} for n, v in both.items()}} for k, p in enumerate(places)]
    return {"status": NONE if hi >= 0 else GATE if passes["candidate"] else SOME, "places": len(places), "place_nights": len(obs), "overall": overall,
            "rmse_change": overall["candidate"]["rmse"] - overall["current"]["rmse"], "rmse_change_95": [float(lo), float(hi)], "meets_gate_numbers": passes,
            "scale": {"all_readings": fit(light, obs, place, natural), "held_out_fits": [min(scales), max(scales)]}, "by_place": rows}


def markdown(r: dict, plot: str) -> str:
    out = ["# Sky meters against the model", "", f"**Result: {r['status']}.**", ""]
    if r["status"] == SHORT:
        out += ["No correction was fitted and no error is given, because there is too little data to judge either.", ""] + [f"- {x}" for x in r["reasons"]]
    else:
        o, (lo, hi), s = r["overall"], r["rmse_change_95"], r["scale"]
        row = lambda name, v: f"| {name} | {v['bias']:+.2f} | {v['mae']:.2f} | {v['rmse']:.2f} | {v['r2']:.2f} |"
        both = lambda p, k, f: f"{p['current'][k]:{f}} / {p['candidate'][k]:{f}}"
        out += [f"{r['places']} places, {r['place_nights']} place-nights. Every place has one vote. Errors are model minus meter, in mag/arcsec²: a positive bias means "
                "the model is darker than the sky. Each corrected value comes from a fit that used neither that place nor that dark-moon period.", "",
                "| | Bias | Mean miss (MAE) | Typical miss (RMSE) | R² |", "| --- | --- | --- | --- | --- |",
                row("Current model", o["current"]), row("With the correction", o["candidate"]), "",
                f"The correction changes the typical miss by {r['rmse_change']:+.2f} mag (95% interval {lo:+.2f} to {hi:+.2f}, resampling places). It multiplies artificial "
                f"light by {s['all_readings']:.2f} when fitted to every reading, and by {s['held_out_fits'][0]:.2f} to {s['held_out_fits'][1]:.2f} in the held-out fits.",
                "", f"The standard is an RMSE of {GATE_RMSE} or less and an R² of {GATE_R2} or more. "
                + " ".join(f"{n} {'reaches' if r['meets_gate_numbers'][k] else 'misses'} those numbers." for k, n in (("current", "The current model"), ("candidate", "The corrected one"))),
                "", f"![Errors by place]({plot})", "", "| Place, brightest sky first | County | Nights | Bias, current / corrected | MAE | RMSE |", "| --- | --- | --- | --- | --- | --- |"]
        out += [f"| {p['name']} | {p['county'] or 'not shown'} | {p['place_nights']} | {both(p, 'bias', '+.2f')} | {both(p, 'mae', '.2f')} | {both(p, 'rmse', '.2f')} |" for p in r["by_place"]]
    out += ["", f"Readings: {r['accepted']} accepted, {r['refused']} refused" + "".join(f"; {n} {what} left out" for what, n in r["left_out"].items() if n) + ".", "",
            "The model's sky values are planning projections, not measurements. This report changes nothing in the app: a person has to review the evidence first. "
            f"Rules: docs/observing/calibration-plan.md, {r['plan']}."]
    return "\n".join(out) + "\n"


def svg(r: dict) -> str:
    """Every night's error, one row per place: the current model above, the corrected one below."""
    left, right, top, row = 230, 20, 74, 34
    wide, high = 900, top + row * r["places"] + 46
    most = max(0.5, *(abs(v) for p in r["by_place"] for n in ("current", "candidate") for v in p[n]["nights"]))
    edge = math.ceil(most * 4) / 4
    x = lambda v: left + (v + edge) / (2 * edge) * (wide - left - right)
    step = 0.25 if edge <= 1 else 0.5 if edge <= 2 else 1
    bottom = top + row * r["places"]
    text = lambda px, py, s, extra="": f'<text x="{px:.0f}" y="{py:.0f}" {extra}>{html.escape(s)}</text>'
    dot = {"current": 'fill="#fff" stroke="#257de0" stroke-width="2"', "candidate": 'fill="#f47230" stroke="#fff" stroke-width="1"'}
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {wide} {high}" font-family="system-ui, sans-serif" font-size="12" fill="#666">',
           f'<title>Errors by place: {r["status"]}</title><rect width="{wide}" height="{high}" fill="#fff"/>',
           text(20, 22, "Model minus meter, mag/arcsec². Each dot is one night; places run from the brightest modeled sky to the darkest", 'fill="#191919"'),
           f'<circle cx="{left + 6}" cy="42" r="4" {dot["current"]}/>', text(left + 16, 46, "Current model"),
           f'<circle cx="{left + 126}" cy="42" r="4" {dot["candidate"]}/>', text(left + 136, 46, "With the correction, held-out nights"),
           text(left + 380, 46, f"Gray band: {GATE_RMSE} either way"),
           f'<rect x="{x(-GATE_RMSE):.0f}" y="{top}" width="{x(GATE_RMSE) - x(-GATE_RMSE):.0f}" height="{bottom - top}" fill="#f3f3f3"/>']
    for k in range(-int(edge / step), int(edge / step) + 1):
        v = k * step
        out += [f'<line x1="{x(v):.0f}" x2="{x(v):.0f}" y1="{top}" y2="{bottom}" stroke="{"#666" if k == 0 else "#e2e2e2"}"/>', text(x(v), bottom + 18, f"{v:+.2f}" if k else "0", 'text-anchor="middle"')]
    out += [text(left, bottom + 38, "model brighter than the meter"), text(wide - right, bottom + 38, "model darker than the meter", 'text-anchor="end"')]
    for i, p in enumerate(r["by_place"]):
        y = top + row * (i + 0.5)
        out.append(text(left - 12, y + 4, p["name"] if len(p["name"]) <= 32 else p["name"][:31] + "…", 'text-anchor="end" fill="#191919"'))
        out += [f'<circle cx="{x(v):.0f}" cy="{y + dy:.0f}" r="4" {dot[n]}/>' for n, dy in (("current", -6), ("candidate", 7)) for v in p[n]["nights"]]
    return "\n".join(out + ["</svg>"]) + "\n"


def main(paths):
    files = [Path(p).resolve() for p in paths]
    if not files:
        raise SystemExit(__doc__)
    if any((sqm.ROOT / "web") in p.parents for p in files):
        raise SystemExit("Keep raw readings out of web/: everything there is published. Use data_private/sqm/.")
    ok, refused = sqm.read(files)
    model = load_model()
    places, left = gather(ok, model)
    r = {"plan": PLAN, "made": dt.date.today().isoformat(), **evaluate(places, model.natural), "accepted": len(ok), "refused": len(refused), "left_out": left,
         "sha256": {"inputs": [digest(p) for p in files], "baseline_a15.bin": digest(DATA / "baseline_a15.bin")}}
    out = {k: files[0].with_suffix(f".calibration.{k}") for k in ("json", "md", "svg")}
    out["json"].write_text(json.dumps(r, indent=1), encoding="utf-8")
    out["md"].write_text(markdown(r, out["svg"].name), encoding="utf-8")
    if r["status"] == SHORT:
        out["svg"].unlink(missing_ok=True)      # a plot from an earlier run would show fitted numbers
    else:
        out["svg"].write_text(svg(r), encoding="utf-8")
    print("\n".join([f"Result: {r['status']}", *r.get("reasons", []), f"Report: {out['md']}"]))
    return 2 if r["status"] == SHORT else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
