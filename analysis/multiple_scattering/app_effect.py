"""What the missing light does to the app's own numbers. Adds "app" to results.json (about three minutes, 4 cores).

    .venv/Scripts/python -m analysis.multiple_scattering.app_effect

Each version is a full offline build in a temporary folder, with the one brightness scale fitted again to the ten reference sites.
The shipped package is never written to. Run analysis.multiple_scattering.run first.
"""
from __future__ import annotations

import json
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from engine import bortle, garstang, spectral
from engine.flux import effective_flux
from ingest import globe_at_night
from pipeline import baseline, build, sanity
from pipeline.config import load_region, load_seed, p
from pipeline.encode import decode_log16, read_codes

from .montecarlo import TERMS
from .reference import first_order
from .run import RESULTS

SHIPPED = garstang.zenith_luminance_per_lm
VERSIONS = {"shipped": (False, False), "curvature": (True, False), "scattering": (False, True), "both": (True, True)}


def kernel(curved, many):
    """A stand-in for engine/garstang.py's kernel: the Earth's curve corrected, all orders of scattering added, or both."""
    r = json.loads(RESULTS.read_text(encoding="utf-8"))
    ratio = {s["turbidity"]: np.array(s["total_over_first"]) for s in r["seasons"].values()}

    def f(distance_m, atm, term):
        km, t = np.atleast_1d(distance_m) / 1000, TERMS.index(term)
        k = first_order(km, atm)[t] if curved else SHIPPED(km * 1000, atm, term)
        return k * np.interp(np.log(km), np.log(r["ring_km"]), ratio[atm.turbidity][t]) if many else k
    return f


def ordinance(e, seed):
    """Zenith magnitude at each site under the "Groveland-style ordinance" (seed/presets.yaml), late at night.

    The rules are web/src/engine/scenario.ts applyFixtureRules and dimCohort, for this one preset: every lamp fully shielded, nothing
    whiter than 3000 K, and dimmed to half from 22:00, so for all of the 01:00-04:00 window.
    """
    pr = seed["presets"]["groveland"]["params"]
    cap, dim, ratio = pr["cct_cap"], pr["curfew"]["dim_level_pct"] / 100, p(seed, "retrofit_lumen_ratio")
    ulor = {u: p(seed, f"ulor_u{u}") for u in range(6)}
    late = (p(seed, "sqm_window_start"), p(seed, "sqm_window_end"))
    art = dict.fromkeys((s["id"] for s in e["sites"]), 0.0)
    for c in e["components"]:
        for s in c["stocks"]:
            on = build.on_fraction(s.get("hours"), late)
            if s["group"] in pr["selection"]["groups"] and s["county"] in pr["selection"]["counties"]:
                cohorts = []
                for k in s["cohorts"]:
                    new = cap if k["spd"] in ("MH", "LED4000") or (k["spd"] == "HPS" and k["u"] > 0) else k["spd"]
                    swapped = k["spd"] in ("HPS", "MH") and new == cap
                    cohorts.append({**k, "spd": new, "u": 0, "lm": k["lm"] * (ratio if swapped else 1)})
                s, on = {**s, "cohorts": cohorts}, on * dim
            for t in TERMS:
                flux = on * effective_flux(s, t, "V", ulor, e["physics"]["albedo"], e["physics"]["spectral_factors"])
                for site in e["sites"]:
                    art[site["id"]] += e["anchor"]["alpha"] * flux * site["contrib"].get(c["id"], {}).get(t, 0.0)
    return {k: round(float(bortle.total_mag(v, p(seed, "natural_zenith_mag"))), 3) for k, v in art.items()}


def meter_scores(rows, summary):
    """The public sky-meter part of pipeline/sanity.py's comparison, and the median miss at each place."""
    places = {}
    for o in rows:
        if o["kind"] == "sqm":
            places.setdefault("%.2f %.2f" % sanity._place(o), []).append(o["residual"])
    return {"meters": {k: summary[k] for k in ("n_sqm", "median_residual_sqm", "mad_sqm", "median_residual_by_place", "median_residual_sqm_late")},
            "meter_places": {k: float(np.median(v)) for k, v in places.items()}}


def rebuild(name):
    curved, many = VERSIONS[name]
    if name != "shipped":
        garstang.zenith_luminance_per_lm = kernel(curved, many)      # the fit to distance
    if curved:
        spectral.zenith_luminance_per_lm = kernel(True, False)       # the color factors stay single-scattering: the ratio is for 555 nm only
    compare, kept = sanity.globe_at_night, {}

    def keep(*args):
        kept.update(meter_scores(*(out := compare(*args))))
        return out
    sanity.globe_at_night = keep
    with tempfile.TemporaryDirectory() as tmp:
        baseline.rebuild(Path(tmp))
        e = json.loads((Path(tmp) / "engine.json").read_text(encoding="utf-8"))
    return name, {
        "alpha": e["anchor"]["alpha"], "rmse_mag": e["anchor"]["rmse_mag"], **kept,
        "sites": {s["id"]: s["model_mag"] for s in e["sites"]},
        "ordinance": ordinance(e, load_seed()),
        "fit_error": {t: e["physics"]["kernel_fits"][t]["max_rel_error"] for t in TERMS}}


def against_shipped(app):
    """Is a version closer to the public meters than the shipped one? One vote per place, resampling the places."""
    old = np.abs(list(app["shipped"]["meter_places"].values()))
    pick = np.random.default_rng(0).integers(len(old), size=(20_000, len(old)))
    for a in app.values():
        gain = old - np.abs(list(a["meter_places"].values()))
        a["meter_places_closer"] = int((gain > 0).sum())
        a["mean_miss_by_place"] = float((old - gain).mean())
        a["gain_95"] = np.percentile(gain[pick].mean(1), [2.5, 97.5]).tolist()


def brightened(target_rmse):
    """The shipped sky simply made brighter until it fits the ten sites as loosely as target_rmse: the control for "both".

    The model reads darker than the meters, so anything that brightens it gets closer to them. This is how much closer for free.
    """
    e = json.loads((baseline.DATA / "engine.json").read_text(encoding="utf-8"))
    f, a15, nat = e["files"]["baseline_a15"], build.make_grids(load_region())[0], e["seed"]["engine"]["natural_zenith_mag"]
    sky = decode_log16(read_codes(baseline.DATA / f["file"], f["shape"]), f["lo"], f["hi"])[0]
    ref, art = np.array([(s["seed_mag"], bortle.luminance_from_mag(s["model_mag"]) - bortle.luminance_from_mag(nat)) for s in e["sites"]]).T
    rmse = lambda x: float(np.sqrt(np.mean((bortle.total_mag(art * x, nat) - ref) ** 2)))
    x = next(x for x in np.arange(1.0, 2.0, 0.01) if rmse(x) >= target_rmse)
    rows, gan = sanity.globe_at_night(a15, sky * x, nat, globe_at_night.observations(a15.bounds())["rows"])
    return {"brighter_by": float(x), "rmse_mag": rmse(x), **meter_scores(rows, gan)}


def main():
    with ProcessPoolExecutor(4) as pool:
        app = dict(pool.map(rebuild, VERSIONS))
    app["shipped, brightened"] = brightened(app["both"]["rmse_mag"])
    against_shipped(app)
    r = json.loads(RESULTS.read_text(encoding="utf-8"))
    RESULTS.write_text(json.dumps({**r, "app": app}, indent=1) + "\n", encoding="utf-8")
    for name, a in app.items():
        print(name, json.dumps(a))


if __name__ == "__main__":
    main()
