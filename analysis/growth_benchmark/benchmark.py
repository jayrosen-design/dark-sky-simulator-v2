"""Does any simple method forecast satellite radiance better than "no change" and the app's LightGBM model? (JAY-37)

    python -m analysis.growth_benchmark.benchmark        # about four minutes; writes results.json

Every forecast stands at an origin year, sees only years up to it, and is scored `h` years later on cells it was not fitted on.
The rule was fixed before the first run. A method earns a change to ml/growth.py only if, on median error, it
  1. beats both "no change" and the app's model in at least three quarters of the origins, including the 6-year one, and
  2. has a 95% block-bootstrap interval for its average gain over each that excludes zero, at 3 and at 6 years.
The two "clipped" rows were added after the first run, which showed that the app maps clipped rates but publishes the score of
unclipped ones. The limits themselves are older than the satellite data (first commit, 2026-09-26), so they were not tuned on it.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

os.environ.setdefault("LOKY_MAX_CPU_COUNT", "4")   # LightGBM takes its thread count from this; the model itself is ml/growth.py's

import numpy as np
from scipy import ndimage
from scipy.stats import rankdata

from ml import growth, trends

HERE = Path(__file__).resolve().parent
FIRST, LAST = 2012, 2024
HORIZONS = (3, 4, 5, 6)         # the model trains on origin-h -> origin, so 6 years is the longest that 13 years can score
LIT = 0.5                       # nW, as in pipeline/viirs_mode.growth_rates, but judged at the origin and never at the target
CLASSES = {"0.5-2 nW": (0.5, 2), "2-10 nW": (2, 10), "over 10 nW": (10, np.inf)}
FOLDS = 5
BUFFER = 3                      # cells (about 3 km) left out of training around every test block, wider than the sensor's blur
CLIP = (-0.01, 0.06)            # per year: the limits pipeline/viirs_mode.growth_rates puts on the rates the app maps
METHODS = ("no_change", "recent_average", "regional_trend", "own_trend", "shrunk_trend",
           "lightgbm", "lightgbm_blocked", "clipped", "clipped_blocked")


def origins(h: int) -> range:
    return range(FIRST + h, LAST - h + 1)


def fold_map(shape, seed: int = 0) -> np.ndarray:
    """A fold number for every cell; whole 16-cell blocks (about 14 km) share one."""
    ids, inverse = np.unique(growth.block_ids(shape), return_inverse=True)
    return (np.random.default_rng(seed).permutation(len(ids)) % FOLDS)[inverse].reshape(shape)


def split(folds: np.ndarray, k: int):
    test = folds == k
    return ~ndimage.binary_dilation(test, np.ones((3, 3)), iterations=BUFFER), test


def own_trend(past: dict[int, np.ndarray], until: int) -> np.ndarray:
    years = [y for y in sorted(past) if y <= until]
    return trends.theil_sen_log_slope(np.array(years, float), np.stack([past[y] for y in years]))


def shrink_weight(past: dict[int, np.ndarray], fit: np.ndarray) -> float:
    """How much of a cell's own trend carried over from the first half of its history to the second: 0 none, 1 all."""
    end = max(past)
    mid = FIRST + (end - FIRST) // 2
    a, b = own_trend(past, mid)[fit], growth._rate(past[mid], past[end], end - mid)[fit]
    return float(np.clip(np.cov(a, b)[0, 1] / a.var(ddof=1), 0, 1))


def simple_rates(past: dict[int, np.ndarray], fit: np.ndarray, h: int) -> dict[str, np.ndarray]:
    """Growth per year by each simple method. Regional numbers come from the `fit` cells only."""
    now, own = past[max(past)], own_trend(past, max(past))
    region = own[fit].mean()
    recent = np.mean([past[y] for y in sorted(past)[-3:]], axis=0)
    return {"no_change": np.zeros_like(own), "recent_average": growth._rate(now, recent, h),
            "regional_trend": np.full_like(own, region), "own_trend": own,
            "shrunk_trend": region + shrink_weight(past, fit) * (own - region)}


def model_rate(past, cov, fit, h, seed: int = 0) -> np.ndarray:
    """The app's LightGBM, fitted on the last `h` years before the origin."""
    now = max(past)
    everywhere = np.ones(fit.shape, bool)
    x = lambda year, m: growth._matrix({**cov, "log_radiance": np.log(np.maximum(past[year], trends.FLOOR))}, m)
    model = growth._fit(x(now - h, fit), growth._rate(past[now - h], past[now], h)[fit], seed)
    return model.predict(x(now, everywhere)).reshape(fit.shape)


def forecast(stack, cov, valid, origin: int, h: int, folds: np.ndarray):
    """Every method's growth rate, plus the cells to score. Methods are handed `past` only, so they can't see the target year."""
    past = {y: v for y, v in stack.items() if y <= origin}
    lit = valid & (past[origin] > LIT)
    out = {m: np.full(lit.shape, np.nan) for m in METHODS}
    for k in range(FOLDS):
        train, test = split(folds, k)
        got = {**simple_rates(past, lit & train, h), "lightgbm_blocked": model_rate(past, cov, lit & train, h)}
        for m, r in got.items():
            out[m][test] = r[test]
    out["lightgbm"] = model_rate(past, cov, lit, h)          # as the app does it: the same cells, earlier years
    out["clipped"], out["clipped_blocked"] = (np.clip(out[m], *CLIP) for m in ("lightgbm", "lightgbm_blocked"))
    return out, lit


def score(rate, now, then, h, rank=True) -> dict:
    err = np.log(np.maximum(now, trends.FLOOR)) + h * rate - np.log(np.maximum(then, trends.FLOOR))
    out = {"median_error_pct": float(np.median(np.abs(np.exp(err) - 1)) * 100), "rmse_log": float(np.sqrt(np.mean(err**2)))}
    out["total_light_error_pct"] = float(((now * np.exp(h * rate)).sum() / then.sum() - 1) * 100)
    seen = growth._rate(now, then, h)
    out["rank_correlation"] = float(np.corrcoef(rankdata(rate), rankdata(seen))[0, 1]) if rank else None
    return out


def bootstrap(cases: list[dict], reps: int = 400, seed: int = 0) -> dict:
    """Average over origins of each method's median error minus that of a reference, with whole blocks resampled together.
    The interval covers which places were sampled, not which years: 13 years can't show how unusual a decade is."""
    n = max(int(c["block"].max()) for c in cases) + 1
    rng = np.random.default_rng(seed)
    draws = [np.ones(n, int)] + [np.bincount(rng.integers(0, n, n), minlength=n) for _ in range(reps)]
    med = np.array([[[np.median(np.repeat(c["ape"][m], d[c["block"]])) for m in METHODS] for c in cases] for d in draws]).mean(axis=1) * 100
    out = {}
    for m in METHODS:
        out[m] = {}
        for ref in ("no_change", "lightgbm", "clipped"):
            diff = med[:, METHODS.index(m)] - med[:, METHODS.index(ref)]
            out[m][ref] = [round(float(v), 2) for v in (diff[0], *np.percentile(diff[1:], [2.5, 97.5]))]
    return out


def load():
    """The app's own background-corrected radiance and covariates on the region grid, from the local cache."""
    from ingest import census
    from pipeline import build, rasterize, viirs_mode
    from pipeline.config import load_region

    a15, _, rg, _ = build.make_grids(load_region())
    stack = viirs_mode.stacks(a15, rg)[1]
    b = rg.bounds()
    ctx = {"places": census.places(b)["features"], "roads": census.major_roads(b)["features"],
           "hu30": rasterize.spread_block_groups(rg, census.block_groups(b)["rows"], "hu")}
    cov = build.region_covariates(rg, ctx)
    return stack, {k: cov[k] for k in growth.FEATURES if k != "log_radiance"}, cov["valid"]


def main():
    stack, cov, valid = load()
    published = growth.backtest(stack, cov, valid & (stack[2018] > LIT))
    published.pop("model")
    folds = fold_map(valid.shape)
    blocks = np.unique(growth.block_ids(valid.shape), return_inverse=True)[1].reshape(valid.shape)
    runs, cases = [], {h: [] for h in HORIZONS}
    for h in HORIZONS:
        for o in origins(h):
            rates, lit = forecast(stack, cov, valid, o, h, folds)
            now, then = stack[o], stack[o + h]
            groups = {"all": lit, **{c: lit & (now > lo) & (now <= hi) for c, (lo, hi) in CLASSES.items()}}
            runs.append({"origin": o, "target": o + h, "horizon": h, "cells": {g: int(m.sum()) for g, m in groups.items()},
                         "shrink_weight": round(shrink_weight({y: v for y, v in stack.items() if y <= o}, lit), 2),
                         "observed_change_pct": float((then[lit].sum() / now[lit].sum() - 1) * 100),
                         "scores": {g: {k: score(r[m], now[m], then[m], h, k not in ("no_change", "regional_trend"))
                                        for k, r in rates.items()} for g, m in groups.items()}})
            seen = np.maximum(then[lit], trends.FLOOR)
            cases[h].append({"block": blocks[lit], "ape": {k: np.abs(now[lit] * np.exp(h * r[lit]) / seen - 1) for k, r in rates.items()}})
            print(h, o, {k: round(v["median_error_pct"], 1) for k, v in runs[-1]["scores"]["all"].items()}, flush=True)
    out = {"published_backtest": published, "gain_vs": {str(h): bootstrap(c) for h, c in cases.items()}, "runs": runs}
    rounded = json.loads(json.dumps(out), parse_float=lambda s: round(float(s), 3))
    (HERE / "results.json").write_text(json.dumps(rounded, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
