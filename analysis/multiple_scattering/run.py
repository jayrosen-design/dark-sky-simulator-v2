"""Check the Monte Carlo, then measure how much light single scattering misses. Writes results.json (about two minutes, 4 cores).

    .venv/Scripts/python -m analysis.multiple_scattering.run
"""
from __future__ import annotations

import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from engine import garstang as G
from pipeline.config import load_seed, p

from .montecarlo import FLAT_M, RING_KM, TERMS, ring_area, simulate
from .reference import first_order, ring_mean, whole_plane

RESULTS = Path(__file__).with_name("results.json")
BATCHES, PHOTONS = 40, 1_000_000
NEAR = RING_KM >= 0.5                           # the distances the check is judged on


def shipped(km, atm, radius=G.EARTH_RADIUS_M):
    """engine/garstang.py as it stands, or with another Earth radius."""
    saved, G.EARTH_RADIUS_M = G.EARTH_RADIUS_M, radius
    try:
        return np.stack([G.zenith_luminance_per_lm(km * 1000, atm, t) for t in TERMS])
    finally:
        G.EARTH_RADIUS_M = saved


def job(args):
    turbidity, g, albedo, radius, seed = args
    return simulate(G.Atmosphere(turbidity, g), PHOTONS, seed, radius, albedo)[0]


def stats(x):
    return x.mean(0), x.std(0, ddof=1) / np.sqrt(len(x))


def main():
    seed = load_seed()
    g, albedo = p(seed, "hg_g"), p(seed, "albedo_effective_v2")
    out = {"ring_km": RING_KM.round(4), "photons_per_season": BATCHES * PHOTONS, "seasons": {}}
    with ProcessPoolExecutor(4) as pool:
        for i, season in enumerate(("summer", "winter")):
            atm = G.Atmosphere(p(seed, f"turbidity_{season}"), g)
            runs = {}
            for j, radius in enumerate((G.EARTH_RADIUS_M, FLAT_M)):
                n = BATCHES if j == 0 else BATCHES // 2
                runs[radius] = np.array(list(pool.map(job, [(atm.turbidity, g, albedo, radius, [i, j, k]) for k in range(n)])))
            flat_all = runs[FLAT_M][:, :, 0, :4].sum(-1)
            planes, plane_err = stats(flat_all)
            mc = {r: x[..., 1:-1] / ring_area(r) for r, x in runs.items()}
            exact = ring_mean(lambda km: first_order(km, atm))
            first, first_err = stats(mc[G.EARTH_RADIUS_M][:, :, 0, 0])
            flat, flat_err = stats(mc[FLAT_M][:, :, 0, 0])
            app_flat = ring_mean(lambda km: shipped(km, atm, np.inf))
            app = ring_mean(lambda km: shipped(km, atm))
            x = mc[G.EARTH_RADIUS_M]
            air, air_err = stats(x[:, :, 0, 1:].sum(2) / exact)
            both, both_err = stats(x[:, :, :, 1:].sum((2, 3)) / exact)
            out["seasons"][season] = {
                "turbidity": atm.turbidity,
                "check": {"first_vs_app_flat_earth": flat / app_flat, "error_flat": flat_err / app_flat, "first_vs_exact": first / exact, "error": first_err / exact,
                          "app_vs_exact": app / exact, "orders_vs_layer_solution": planes / whole_plane(atm), "orders_error": plane_err / planes},
                "total_over_first": 1 + both, "total_error": both_err,
                "total_over_first_black_ground": 1 + air, "black_ground_error": air_err,
                "by_order_over_first": x.sum(2).mean(0).transpose(0, 2, 1) / exact[..., None],
                "garstang_1989_over_first": ring_mean(lambda km: first_order(km, atm, published_double=True)) / exact}
    out = json.loads(json.dumps(out, default=lambda a: np.round(a, 4).tolist()))
    kept = json.loads(RESULTS.read_text(encoding="utf-8")) if RESULTS.exists() else {}
    RESULTS.write_text(json.dumps({**kept, **out}, indent=1) + "\n", encoding="utf-8")
    report(out)


def report(out):
    show = [int(np.argmin(np.abs(RING_KM - d))) for d in (0.5, 1, 2, 5, 10, 20, 30, 50, 100)]
    for season, s in out["seasons"].items():
        c = {k: np.array(v) for k, v in s["check"].items()}
        print(f"\n{season} (turbidity {s['turbidity']}): orders 1-4 over all distances against the layer solution\n", c["orders_vs_layer_solution"], "+-", c["orders_error"])
        for t, term in enumerate(TERMS):
            print(f"{term}: first order against the app on a flat Earth, worst {np.abs(c['first_vs_app_flat_earth'][t][NEAR] - 1).max():.3f};"
                  f" against the exact integral, worst {np.abs(c['first_vs_exact'][t][NEAR] - 1).max():.3f}")
            print("    km  app/exact  1st/flat   1st/exact        total/first      black ground  Garstang")
            for i in show:
                print(f"{RING_KM[i]:6.1f}  {c['app_vs_exact'][t][i]:8.3f}  {c['first_vs_app_flat_earth'][t][i]:8.3f}  {c['first_vs_exact'][t][i]:.3f}+-{c['error'][t][i]:.3f}"
                      f"  {s['total_over_first'][t][i]:6.3f}+-{s['total_error'][t][i]:.3f}  {s['total_over_first_black_ground'][t][i]:6.3f}  {s['garstang_1989_over_first'][t][i]:8.3f}")


if __name__ == "__main__":
    main()
