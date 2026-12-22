"""Synthetic benchmark: how often does each test find a drop of known size, and how often does it raise a false alarm?

    python -m analysis.monthly_change.benchmark        # about two minutes; writes results.json

NOTHING HERE IS AN OBSERVED CHANGE. The noise is fitted to the cached 2012-2024 yearly data; the monthly series, the missing months
and the steps are simulated. The month-to-month scatter is an assumption until monthly data is fetched (fetch_monthly.py).
"""
from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

import numpy as np

from ingest import census
from ml import trends
from pipeline import build, rasterize, viirs_mode
from pipeline.config import load_region

from . import noise
from .detect import baseline, covariance, deepest, scan, splits

HERE = Path(__file__).resolve().parent
N = 12 * noise.YEARS
ALPHA = 0.001                   # one false alarm in a thousand cells, as in ADR 0012
STEPS = (0, -15, -20, -30, -40, -50, -65)
AT = 90                         # the step starts in month 90 of 156 (July 2019)
MIN_DROP = 0.20                 # as in the yearly test
SCATTER = 0.10                  # with the slow part this gives about 17% a month; published range 15-20% (see README)
KNOWN = (AT - 3, AT + 3)        # a work order gives the date to within three months
KNOWN_ALPHA = 0.01              # one place and one date is one question, not 29,000


def season(n: int = N) -> np.ndarray:
    return 0.08 * np.cos(2 * np.pi * np.arange(n) / 12)


def patterns(rng, k: int, share: float = 1.0) -> np.ndarray:
    """Missing months, `k` patterns: 8% of dry-season and 20% of June-September months (an assumption), scaled by `share`."""
    p = np.where(np.isin(np.arange(N) % 12, (5, 6, 7, 8)), 0.20, 0.08) * share
    return rng.random((k, N)) >= p


def simulate(rng, cov, step_pct: float, sims: int, at: int = AT) -> np.ndarray:
    y = np.linalg.cholesky(cov) @ rng.standard_normal((N, sims))
    y += season()[:, None] + 0.02 * (np.arange(N) / 12)[:, None]
    y[at:] += np.log1p(step_pct / 100)
    return y


def yearly(y: np.ndarray, valid: np.ndarray) -> np.ndarray:
    """The yearly values the app's test would see: the mean of each year's clear months."""
    w = valid.reshape(-1, 12, 1)
    return (y.reshape(-1, 12, y.shape[1]) * w).sum(axis=1) / w.sum(axis=1)


def yearly_scan(z: np.ndarray):
    n = z.shape[0]
    return deepest(*scan(z, np.ones(n, bool), np.eye(n), baseline(n, 1), np.arange(3, n - 2)))[:2]


def run(cov_true, cov_assumed, step, sims, seed, share=1.0, k=60, at=AT, window=None):
    """Best drop per simulated cell for the monthly test and the yearly one, plus what the app's own test says. Every run sees the
    same missing months, so differences between runs come from the noise and the step."""
    rng = np.random.default_rng(seed)
    out = {"month_t": [], "month_d": [], "known_t": [], "known_d": [], "year_t": [], "year_d": [], "app": []}
    for v in patterns(np.random.default_rng(0), k, share):
        y = simulate(rng, cov_true, step, sims // k, at)
        t, d, _ = deepest(*scan(y, v, cov_assumed, baseline(N), splits(v)))
        out["month_t"].append(t), out["month_d"].append(d)
        w = window or KNOWN
        ks = splits(v, window=w)
        if len(ks) == w[1] - w[0] + 1:
            t, d, _ = deepest(*scan(y, v, cov_assumed, baseline(N), ks))
        else:                                   # too few clear months around the date: the answer is "unknown", so nothing is found
            t, d = np.full(y.shape[1], np.inf), np.zeros(y.shape[1])
        out["known_t"].append(t), out["known_d"].append(d)
        z = yearly(y, v)
        t, d = yearly_scan(z)
        out["year_t"].append(t), out["year_d"].append(d)
        sy, sp, _, _ = trends.step_change(np.arange(2012, 2012 + noise.YEARS), 20 * np.exp(z)[:, None, :])
        out["app"].append((sy[0] > 0) & (sp[0] < 0))
    return {k: np.concatenate(v) for k, v in out.items()}


def cutoffs(r) -> dict:
    return {"month": float(np.quantile(r["month_t"], ALPHA)), "year": float(np.quantile(r["year_t"], ALPHA)),
            "known": float(np.quantile(r["known_t"][np.isfinite(r["known_t"])], KNOWN_ALPHA))}


def rates(r, cut) -> dict:
    big = np.log1p(-MIN_DROP)
    return {"app_yearly": float(r["app"].mean()),
            **{f"{k}_test": float(((r[f"{k}_t"] <= cut[k]) & (r[f"{k}_d"] <= big)).mean()) for k in ("year", "month", "known")},
            "known_unknown": float(np.isinf(r["known_t"]).mean())}


def town_scatter(arr, a15, bbox, names) -> dict:
    """Yearly scatter of whole towns: their lit cells added up, then the same line fit. Measured, not simulated."""
    lit = trends.lit_mask(arr)
    cm = trends.common_mode(arr, lit)
    m1, _ = trends._designs(noise.YEARS, 3)
    out = {}
    for f in census.places(bbox)["features"]:
        name = f["properties"]["BASENAME"]
        if name in names:
            m = rasterize.polygon_mask(a15, [f["geometry"]]) & lit
            y = np.log(arr[:, m].sum(axis=1)) - cm
            out[name] = {"lit_cells": int(m.sum()), "scatter": float(np.sqrt(((m1 @ y) ** 2).sum() / (noise.YEARS - 2)))}
    return out


def on_real_cells(arr, step_pct=-30) -> dict:
    """The app's yearly test on the real yearly values, with a step multiplied into cells it doesn't flag today."""
    years = np.array(viirs_mode.YEARS, dtype=float)
    lit = trends.lit_mask(arr)
    cm = trends.common_mode(arr, lit)
    quiet = lit & (trends.step_change(years, arr, common=cm)[0] == 0)
    cut = arr.copy()
    cut[7:] *= 1 + step_pct / 100
    sy, sp, _, _ = trends.step_change(years, cut, common=cm)
    return {"cells": int(quiet.sum()), "step_pct": step_pct, "found": float(((sy > 0) & (sp < 0))[quiet].mean())}


def smallest_found(power: dict, key: str, share: float = 0.8):
    """Smallest simulated drop found at least `share` of the time, read between the simulated sizes; None if none is."""
    pts = [(-int(s), r[key]) for s, r in power.items() if int(s) < 0]
    for (a, pa), (b, pb) in zip(pts, pts[1:]):
        if pa < share <= pb:
            return round(a + (b - a) * (share - pa) / (pb - pa))
    return pts[0][0] if pts[0][1] >= share else None


def main():
    region = load_region()
    a15, _, rg, _ = build.make_grids(region)
    s15, _, _ = viirs_mode.stacks(a15, rg)
    arr = np.stack([s15[y] for y in viirs_mode.YEARS])
    facts = noise.yearly_facts(arr)
    fit = {k: noise.fit(facts[f"scatter_{k}"], facts["carry_over"], SCATTER) for k in ("q25", "median", "q75")}
    cov = {k: covariance(N, f["slow"], f["tau"], f["scatter"]) for k, f in fit.items()}
    mid = cov["median"]

    cut = cutoffs(run(mid, mid, 0, 200_000, seed=1))
    power = {str(s): rates(run(mid, mid, s, 20_000, seed=10 - s), cut) for s in STEPS}

    # The month-to-month scatter is the assumption everything rests on, so: the same drop, with cutoffs set properly for each value.
    by_scatter = {}
    for m in (0.05, SCATTER, 0.15):
        f = noise.fit(facts["scatter_median"], facts["carry_over"], m)
        c = covariance(N, f["slow"], f["tau"], m)
        own = cut if m == SCATTER else cutoffs(run(c, c, 0, 100_000, seed=2))
        by_scatter[f"{m:.2f}"] = {"noise": f, "drop_30": rates(run(c, c, -30, 20_000, seed=40), own),
                                  # cutoffs meant for SCATTER, used where the truth is m
                                  "wrong_cutoffs": {"no_change": rates(run(c, mid, 0, 60_000, seed=101), cut),
                                                    "drop_30": rates(run(c, mid, -30, 20_000, seed=102), cut)}}

    def pair(c, at=AT, **kw):
        w = (at - 3, at + 3)
        return {"no_change": rates(run(c, mid, 0, 60_000, seed=101, at=at, window=w, **kw), cut),
                "drop_30": rates(run(c, mid, -30, 20_000, seed=102, at=at, window=w, **kw), cut)}
    stress = {"quiet cells (lower quarter)": pair(cov["q25"]), "noisy cells (upper quarter)": pair(cov["q75"]),
              "twice as many missing months": pair(mid, share=2.0), "drop starts in January": pair(mid, at=84),
              "drop 24 months before the data ends": pair(mid, at=N - 24), "drop 12 months before the data ends": pair(mid, at=N - 12)}

    # Whole towns have less noise than one cell. Their monthly noise is assumed to shrink as their yearly scatter does.
    towns = town_scatter(arr, a15, rg.bounds(), ("Chiefland", "Bronson", "Williston", "Cedar Key", "Archer", "Newberry"))
    for t in towns.values():
        c = mid * (t["scatter"] / facts["scatter_median"]) ** 2
        found = {str(s): rates(run(c, mid, s, 10_000, seed=105), cut) for s in STEPS[1:]}
        t["found_known_date"] = {s: r["known_test"] for s, r in found.items()}
        t["smallest_drop_found_80pct"] = smallest_found(found, "known_test")

    res = {"made": dt.date.today().isoformat(), "synthetic": True, "alpha": ALPHA, "known_alpha": KNOWN_ALPHA, "min_drop_pct": MIN_DROP * 100,
           "yearly_facts": facts, "noise": fit, "cutoffs_t": cut,
           "app_test_on_even_noise": trends.detection_rates(facts["scatter_median"], noise.YEARS), "app_test_on_real_cells": on_real_cells(arr),
           "power": power, "smallest_drop_found_80pct": {k: smallest_found(power, k) for k in ("app_yearly", "year_test", "month_test", "known_test")},
           "by_scatter": by_scatter, "stress": stress, "towns": towns}
    (HERE / "results.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    return res


if __name__ == "__main__":
    print(json.dumps(main(), indent=1))
