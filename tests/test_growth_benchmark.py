"""The growth benchmark (JAY-37): training and test places stay apart, the target year stays hidden, and skill appears only where it exists."""
import inspect

import numpy as np
import pytest

pytest.importorskip("lightgbm")

from analysis.growth_benchmark import benchmark as B
from pipeline import viirs_mode

SHAPE, YEARS = (64, 64), range(2012, 2025)
FOLDS = B.fold_map(SHAPE)


def world(rate, noise, seed=0):
    """Radiance growing at `rate` per cell with independent yearly noise, and covariates that carry no signal."""
    rng = np.random.default_rng(seed)
    base = np.exp(rng.uniform(np.log(2), np.log(50), SHAPE))
    stack = {y: base * np.exp(rate * (y - 2012) + rng.normal(0, noise, SHAPE)) for y in YEARS}
    cov = {k: rng.uniform(0, 10, SHAPE) for k in ("d_road_km", "d_urban_km", "hu_density", "elevation", "conservation")}
    return stack, cov


def scores(stack, cov, origin=2018, h=6):
    rates, lit = B.forecast(stack, cov, np.ones(SHAPE, bool), origin, h, FOLDS)
    return {m: B.score(r[lit], stack[origin][lit], stack[origin + h][lit], h, rank=np.ptp(r[lit]) > 1e-9) for m, r in rates.items()}


def test_training_cells_are_never_in_or_beside_a_test_block():
    tested = np.zeros(SHAPE, int)
    for k in range(B.FOLDS):
        train, test = B.split(FOLDS, k)
        tested += test
        r, c = np.nonzero(train)
        tr, tc = np.nonzero(test)
        nearest = min(np.maximum(abs(tr - a), abs(tc - b)).min() for a, b in zip(r, c))
        assert train.any() and nearest > B.BUFFER
    assert np.all(tested == 1)
    assert all(len(np.unique(FOLDS[r:r + 16, c:c + 16])) == 1 for r in range(0, 64, 16) for c in range(0, 64, 16))


def test_forecasts_do_not_change_when_the_future_does():
    stack, cov = world(0.02, 0.05)
    other = {y: v if y <= 2018 else v * 1000 for y, v in stack.items()}
    a, lit = B.forecast(stack, cov, np.ones(SHAPE, bool), 2018, 6, FOLDS)
    b, lit2 = B.forecast(other, cov, np.ones(SHAPE, bool), 2018, 6, FOLDS)
    assert np.array_equal(lit, lit2) and all(np.array_equal(a[m], b[m]) for m in B.METHODS)


def test_a_held_out_block_cannot_influence_its_own_forecast():
    # Brighten one test block's history: fitted methods must predict the rest of its fold exactly as before.
    stack, cov = world(0.02, 0.05)
    k = FOLDS[0, 0]
    other = {y: v.copy() for y, v in stack.items()}
    other[2018][:16, :16] *= 3
    elsewhere = (FOLDS == k) & (np.indices(SHAPE).max(axis=0) >= 16)
    a, b = (B.forecast(s, cov, np.ones(SHAPE, bool), 2018, 6, FOLDS)[0] for s in (stack, other))
    assert elsewhere.any()
    assert all(np.array_equal(a[m][elsewhere], b[m][elsewhere]) for m in ("regional_trend", "shrunk_trend", "lightgbm_blocked"))


def test_the_clipped_forecast_uses_the_limits_the_app_uses():
    assert inspect.signature(viirs_mode.growth_rates).parameters["clip"].default == B.CLIP


def test_a_planted_signal_is_found():
    rate = np.random.default_rng(1).normal(0.02, 0.03, SHAPE)       # lasting differences between cells, unrelated to covariates
    s = scores(*world(rate, 0.02))
    for m in ("own_trend", "shrunk_trend"):
        assert s[m]["rank_correlation"] > 0.9 and s[m]["median_error_pct"] < s["no_change"]["median_error_pct"] / 2
    stack, cov = world(0, 0.02)
    planted = {y: v * np.exp(0.006 * cov["d_road_km"] * (y - 2012)) for y, v in stack.items()}     # growth follows a covariate
    s = scores(planted, cov)
    assert s["lightgbm_blocked"]["rank_correlation"] > 0.8
    assert s["lightgbm_blocked"]["median_error_pct"] < s["no_change"]["median_error_pct"] / 2


def test_pure_noise_shows_no_skill():
    s = scores(*world(0, 0.10))
    for m in ("own_trend", "shrunk_trend", "lightgbm", "lightgbm_blocked"):
        assert s[m]["median_error_pct"] > s["no_change"]["median_error_pct"] - 0.3
    for m in ("own_trend", "lightgbm", "lightgbm_blocked"):
        assert s[m]["rank_correlation"] < 0.1
    # Averaging three years "ranks growth" even here: it removes noise from the starting year. That is not a forecast of growth.
    assert s["recent_average"]["rank_correlation"] > 0.3
