"""Is a newly fetched year like the years before it? Run this before anything uses the new year.

    .venv/Scripts/python -m analysis.growth_benchmark.check_year 2025

"OUTSIDE" doesn't prove the year is bad (airglow follows the solar cycle), but someone has to explain it first. Reads the cache only.
"""
import sys

import numpy as np

from ingest import viirs_gee
from pipeline import build, viirs_mode
from pipeline.config import load_region


def facts(data: dict, dark: np.ndarray, year: int) -> dict:
    (rad, n), (before, _) = data[year], data[year - 1]
    a, b = before - np.median(before[dark]), rad - np.median(rad[dark])
    lit = a > 0.5
    return {"clear nights, typical cell": np.median(n), "clear nights, worst cell": n.min(), "background, nW": np.median(rad[dark]),
            "change in a lit cell since the year before, %": (np.median(b[lit] / a[lit]) - 1) * 100,
            "match with the year before (1 = same pattern)": np.corrcoef(np.log(np.maximum(a[lit], 0.05)), np.log(np.maximum(b[lit], 0.05)))[0, 1]}


def compare(data: dict, new: int) -> dict[str, bool]:
    past = [y for y in viirs_mode.YEARS if y < new]
    med = np.median([data[y][0] for y in past], axis=0)
    dark = med <= np.quantile(med, 0.2)                 # the app's background rule: the darkest fifth of the grid
    old, got = [facts(data, dark, y) for y in past[1:]], facts(data, dark, new)
    inside = {}
    for k, v in got.items():
        lo, hi = min(o[k] for o in old), max(o[k] for o in old)
        inside[k] = bool(lo <= v <= hi)
        print(f"  {k}: {v:.2f}; earlier years {lo:.2f} to {hi:.2f}{'' if inside[k] else '   <-- OUTSIDE'}")
    return inside


if __name__ == "__main__":
    new = int(sys.argv[1])
    a15, _, rg, _ = build.make_grids(load_region())
    for name, g in (("module_a", a15), ("region", rg)):
        years = [y for y in viirs_mode.YEARS if y < new] + [new]
        if not viirs_gee.available(g, years):
            sys.exit(f"{name}: {new} is not in the cache yet")
        print(name, new)
        compare(viirs_gee.annual_medians(g, years), new)
