"""The monthly change experiment (JAY-39): the test's arithmetic, its false-alarm rate, and when it must say "unknown"."""
import numpy as np
import pytest

from analysis.monthly_change import benchmark as B
from analysis.monthly_change import noise
from analysis.monthly_change.detect import baseline, covariance, deepest, scan, splits, verdict
from analysis.monthly_change.fetch_monthly import month_scatter
from ml import trends

COV = covariance(B.N, 0.136, 18, 0.10)
CUT = -4.44            # results.json, cutoffs_t.month


def test_with_even_noise_it_is_the_yearly_test():
    y = np.random.default_rng(0).normal(size=(13, 200))
    t, d = scan(y, np.ones(13, bool), np.eye(13), baseline(13, 1), np.arange(3, 11))
    f, k, step = trends._sup_f(y, 3)
    i = (t**2).argmax(axis=0)
    assert np.allclose((t**2).max(axis=0), f) and np.array_equal(i + 3, k)
    assert np.allclose(d[i, np.arange(200)], step)


def test_seasons_trends_and_gaps_are_not_drops():
    # A clean series with a strong season, a trend and missing months must fit without any step at all.
    t = np.arange(B.N)
    y = 0.3 * np.cos(2 * np.pi * t / 12) - 0.03 * t / 12
    valid = np.random.default_rng(1).random(B.N) > 0.15
    d = scan(y[:, None], valid, COV, baseline(B.N), splits(valid))[1]
    assert np.abs(d).max() < 1e-8


def test_false_alarms_match_the_rate_the_cutoff_was_set_for():
    r = B.run(COV, COV, 0, 60_000, seed=77)
    assert 0.0004 < (r["month_t"] <= CUT).mean() < 0.0020


def test_monthly_beats_yearly_on_a_30_percent_drop():
    r = B.rates(B.run(COV, COV, -30, 6_000, seed=78), {"month": CUT, "year": -7.72, "known": -2.94})
    assert r["month_test"] > 0.15 > r["app_yearly"] > r["year_test"]
    assert r["known_test"] > 0.6


def test_noise_model_agrees_with_the_yearly_data_it_is_fitted_to():
    f = noise.fit(0.0969, 0.2645, 0.10)
    assert f["scatter_year"] == pytest.approx(0.0969, abs=0.001) and f["carry_over"] == pytest.approx(0.2645, abs=0.03)


def quiet_series(step=0.0, at=90, seed=5):
    y = 0.02 * np.random.default_rng(seed).standard_normal(B.N) + B.season()
    y[at:] += np.log1p(step)
    return y


def test_verdict_names_a_clear_drop_and_its_month():
    v = verdict(quiet_series(-0.4), np.ones(B.N, bool), COV, CUT)
    assert v.result == "drop" and v.month == 90 and v.months[0] <= 90 <= v.months[1]
    assert v.change_pct == pytest.approx(-40, abs=3)


def test_verdict_does_not_call_a_rise_or_a_small_dip_a_drop():
    ok = np.ones(B.N, bool)
    assert verdict(quiet_series(+0.4), ok, COV, CUT).result == "no drop found"
    small = verdict(quiet_series(-0.1), ok, COV, CUT)
    assert small.result == "no drop found" and "smaller" in small.why


def test_verdict_is_unknown_without_enough_clear_months():
    cloudy = np.zeros(B.N, bool)
    cloudy[::4] = True
    assert verdict(quiet_series(-0.5), cloudy, COV, CUT).result == "unknown"
    # A known date with a cloudy year after it, or with less than a year of data after it.
    gap = np.ones(B.N, bool)
    gap[90:98] = False
    assert verdict(quiet_series(-0.5), gap, COV, -2.94, window=(87, 93)).result == "unknown"
    assert verdict(quiet_series(-0.5, at=B.N - 6), np.ones(B.N, bool), COV, -2.94, window=(B.N - 9, B.N - 3)).result == "unknown"


def test_month_scatter_is_read_through_a_season_a_slow_drift_and_gaps():
    rng = np.random.default_rng(9)
    y = np.linalg.cholesky(COV) @ rng.standard_normal((B.N, 400)) + B.season()[:, None]
    assert np.median(month_scatter(y, rng.random(y.shape) > 0.1)) == pytest.approx(0.105, abs=0.01)


def test_chance_flags_rise_when_noise_carries_over():
    noise_levels = np.full(1000, 0.097)
    independent = trends.false_rate_with_memory(noise_levels, -0.157)
    measured = trends.false_rate_with_memory(noise_levels, 0.265)
    assert independent < 0.0015 and 0.008 < measured < 0.02
