"""Why does the model read darker than the public sky meters? Rebuild it with one assumption changed at a time (JAY-36).

    python -m analysis.calibration.bias        # nine builds, two at once: about five minutes; writes results.json

Each build goes to a temporary folder with the network blocked, as in pipeline/baseline.py. Nothing in web/ is touched, and nothing
here is a calibration: it asks which assumptions could move the bias, not which value is right.
"""
from __future__ import annotations

import datetime as dt
import json
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from engine.bortle import luminance_from_mag, total_mag
from engine.grid import Grid, sample_bilinear
from ingest import globe_at_night
from pipeline import baseline, build, sanity
from pipeline.encode import decode_log16, read_codes

HERE = Path(__file__).resolve().parent
PRIVATE = "private_fixtures_per_hu_blended"         # commercial light is set equal to residential light, so this moves both
SHIPPED = "as shipped"
CASES = {
    SHIPPED: {},
    "clear air, turbidity 2.0 / 2.0": {"turbidity_summer": 2.0, "turbidity_winter": 2.0},
    "hazy air, turbidity 5.0 / 5.0": {"turbidity_summer": 5.0, "turbidity_winter": 5.0},
    "ground reflects 8%": {"albedo_effective_v2": 0.08},
    "ground reflects 25%": {"albedo_effective_v2": 0.25},
    "half the private light": {PRIVATE: 0.5},                                           # these two are factors, not values
    "twice the private light": {PRIVATE: 2.0},
    "natural sky 21.8, not 22.0": {"natural_zenith_mag": 21.8},
}
EVENING = {"sqm_window_start": "20:30", "sqm_window_end": "22:30"}      # the app's evening hours, when sports lights are on


def rebuild(changes: dict) -> dict:
    """Sky light at every meter reading and reference site, from a build with `changes` in the seed."""
    load = build.load_seed

    def changed():
        seed = load()
        for k, v in changes.items():
            q = seed["engine"]["params"][k]
            q["value"] = q["value"] * v if k == PRIVATE else v
        return seed
    build.load_seed = changed
    natural = changed()["engine"]["params"]["natural_zenith_mag"]["value"]
    with tempfile.TemporaryDirectory() as tmp:
        baseline.rebuild(Path(tmp))
        e = json.loads((Path(tmp) / "engine.json").read_text(encoding="utf-8"))
        m, g = e["files"]["baseline_a15"], e["grids"]["a15"]
        light = decode_log16(read_codes(Path(tmp) / m["file"], m["shape"]), m["lo"], m["hi"])[0]
    grid = Grid(g["west"], g["south"], g["res_deg"], g["nx"], g["ny"])
    rows = [r for r in sanity.globe_at_night(grid, light, natural, globe_at_night.observations(grid.bounds())["rows"])[0] if r["kind"] == "sqm"]
    return {"natural": natural, "alpha": e["anchor"]["alpha"], "rows": rows,
            "light": sample_bilinear(grid, light, [r["lon"] for r in rows], [r["lat"] for r in rows]),
            "site_light": np.array([luminance_from_mag(s["model_mag"]) for s in e["sites"]]) - luminance_from_mag(natural),
            "site_mag": np.array([s["seed_mag"] for s in e["sites"]])}


def middle(res, rows) -> dict:
    """Median residual (model minus reading; positive means the model is darker), over readings and with one vote per place."""
    places: dict = {}
    for v, r in zip(res, rows):
        places.setdefault(sanity._place(r), []).append(v)
    return {"readings": len(rows), "places": len(places), "median": float(np.median(res)) if rows else None,
            "median_by_place": float(np.median([np.median(v) for v in places.values()])) if rows else None}


def hours_after_6pm(r) -> float:
    h, m = r["time"].split(":")[:2]
    return (int(h) + int(m) / 60 - 18) % 24


GROUPS = {
    "May to October": lambda r: 5 <= int(r["date"][5:7]) <= 10,
    "November to April": lambda r: not 5 <= int(r["date"][5:7]) <= 10,
    "before 11 pm": lambda r: hours_after_6pm(r) < 5,
    "11 pm to 1 am": lambda r: 5 <= hours_after_6pm(r) < 7,
    "1 to 4 am, the hours the model describes": lambda r: 7 <= hours_after_6pm(r) < 10,
}


def groups(res, rows) -> dict:
    out = {}
    for name, inside in GROUPS.items():
        i = [k for k, r in enumerate(rows) if inside(r)]
        out[name] = middle(res[i], [rows[k] for k in i])
    return out


def spread(res, rows, n=10_000) -> dict:
    """95% intervals for the two medians, resampling places: repeat readings at one place are not separate evidence."""
    of = [sanity._place(r) for r in rows]
    places = [res[[k for k, q in enumerate(of) if q == p]] for p in sorted(set(of))]
    pick = np.random.default_rng(36).integers(len(places), size=(n, len(places)))
    each = np.array([np.median(v) for v in places])
    return {"median": np.quantile([np.median(np.concatenate([places[k] for k in i])) for i in pick], [0.025, 0.975]).tolist(),
            "median_by_place": np.quantile(np.median(each[pick], axis=1), [0.025, 0.975]).tolist()}


def rmse(b, scale=1.0) -> float:
    return float(np.sqrt(np.mean((total_mag(scale * b["site_light"], b["natural"]) - b["site_mag"]) ** 2)))


def main():
    with ProcessPoolExecutor(max_workers=2, max_tasks_per_child=1) as pool:         # a fresh process each: rebuild() leaves a hook behind
        *built, evening = pool.map(rebuild, [*CASES.values(), EVENING])
    built = dict(zip(CASES, built))
    ship = built[SHIPPED]
    rows, obs = ship["rows"], np.array([r["sqm"] for r in ship["rows"]])
    start = total_mag(ship["light"], ship["natural"]) - obs
    cases = {}
    for name, b in built.items():
        res = total_mag(b["light"], b["natural"]) - obs
        # The build refits its one brightness scale to the ten reference values. Undo that to see what the change does by itself.
        alone = total_mag(b["light"] * ship["alpha"] / b["alpha"], b["natural"]) - obs
        cases[name] = {**middle(res, rows), "rmse_references": rmse(b), "scale_refitted": b["alpha"] / ship["alpha"],
                       "median_before_refit": float(np.median(alone)), "mean_shift": float(np.mean(res - start)),
                       "mean_shift_before_refit": float(np.mean(alone - start)), "groups": groups(res, rows)}

    # How much more artificial light would bring the median to zero, and what that does to the fit at the reference sites.
    scales = np.geomspace(0.5, 5, 2001)
    med = np.median(total_mag(scales[:, None] * ship["light"], ship["natural"]) - obs, axis=1)
    s = float(scales[np.argmin(np.abs(med))])
    of = [sanity._place(r) for r in rows]
    most = max(set(of), key=of.count)
    there = [k for k, q in enumerate(of) if q == most]
    seasons = [{q for q, r in zip(of, rows) if GROUPS[g](r)} for g in ("May to October", "November to April")]
    # The reference values describe late night, so the evening sky keeps the late-night brightness scale, as in the app.
    late = total_mag(evening["light"] * ship["alpha"] / evening["alpha"], ship["natural"]) - obs
    res = {"made": dt.date.today().isoformat(), "status": "a check on assumptions, not a calibration", "interval_95": spread(start, rows), "cases": cases,
           "evening_sky": {"groups": groups(late, rows), "busiest_place_brighter_by": float(np.median(start[there] - late[there]))},
           "scale_that_zeroes_the_median": {"scale": s, "rmse_references": rmse(ship, s)},
           "places_read_in_both_seasons": len(seasons[0] & seasons[1]),
           "busiest_place": {"readings": len(there), "nights": len({rows[k]["date"] for k in there}), "lowest": float(start[there].min()), "highest": float(start[there].max()),
                             "groups": groups(start[there], [rows[k] for k in there])}}
    (HERE / "results.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    return res


if __name__ == "__main__":
    print(json.dumps(main(), indent=1))
