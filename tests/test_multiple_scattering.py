"""The multiple-scattering check (JAY-180): the Monte Carlo against sums done without random numbers, and what was saved from it."""
import json

import numpy as np
import pytest

from analysis.multiple_scattering import montecarlo as M
from analysis.multiple_scattering.reference import first_order, ring_mean, whole_plane
from analysis.multiple_scattering.run import NEAR, RESULTS, shipped
from engine import garstang as G

ATM = G.Atmosphere(3.5, 0.8)
SAVED = json.loads(RESULTS.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def round_earth():
    return M.simulate(ATM, 200_000, seed=1)[0][..., 1:-1] / M.ring_area()


@pytest.fixture(scope="module")
def flat_earth():
    return M.simulate(ATM, 200_000, seed=2, radius=M.FLAT_M)[0]


def test_no_light_is_lost_or_made():
    n = 20_000
    emitted = 2 * np.pi * M.emission(np.random.default_rng(3).random(n)).sum(1) / n
    assert emitted == pytest.approx([1, 1], abs=0.03)                     # each term sends out one lumen
    for albedo in (0.0, 0.15, 1.0):
        fate = M.simulate(ATM, n, seed=3, albedo=albedo)[1]
        assert fate["escaped"] + fate["absorbed"] == pytest.approx(emitted, rel=1e-9)
        assert (fate["absorbed"] > 0).all() == (albedo < 1)


def test_first_order_matches_the_app_on_a_flat_earth(flat_earth):
    first = flat_earth[:, 0, 0, 1:-1] / M.ring_area(M.FLAT_M)
    app = ring_mean(lambda km: shipped(km, ATM, np.inf))
    err = np.abs(first / app - 1)[:, NEAR]
    assert err.max() < 0.10 and err.mean() < 0.025                        # noise at this size; 40 million photons get within 1%, or 5% where the app starts at 5 m


def test_first_order_matches_the_round_earth_integral(round_earth):
    err = np.abs(round_earth[:, 0, 0] / ring_mean(lambda km: first_order(km, ATM)) - 1)[:, NEAR]
    assert err.max() < 0.10 and err.mean() < 0.025


def test_later_orders_match_the_layer_solution(flat_earth):
    got = flat_earth[:, 0].sum(-1)[:, :4]
    assert got == pytest.approx(whole_plane(ATM), rel=0.05)


def test_ratio_never_below_one_and_the_saved_table_is_reproduced(round_earth):
    ratio = 1 + round_earth[:, :, 1:].sum((1, 2)) / ring_mean(lambda km: first_order(km, ATM))
    saved = np.array(SAVED["seasons"]["summer"]["total_over_first"])
    assert (ratio >= 1).all() and (saved >= 1).all()
    assert ratio[:, NEAR] == pytest.approx(saved[:, NEAR], rel=0.15)
    assert (np.diff(saved[:, NEAR]) > 0).all()                            # single scattering misses more the farther the lamp


def test_a_black_ground_sends_nothing_back():
    score = M.simulate(ATM, 20_000, seed=4, albedo=0.0)[0]
    assert score[:, 1].sum() == 0 and score[:, 0].sum() > 0


def test_same_seed_same_answer():
    a, b, c = (M.simulate(ATM, 5_000, seed=s)[0] for s in (7, 7, 8))
    assert np.array_equal(a, b) and not np.array_equal(a, c)


def test_ordinance_agrees_with_the_app():
    """The Python copy of the preset gives the numbers the browser engine froze in docs/baseline (Levy County only)."""
    from analysis.multiple_scattering.app_effect import ordinance
    from pipeline.baseline import DATA, ROOT
    from pipeline.config import load_seed
    seed = load_seed()
    seed["presets"]["groveland"]["params"]["selection"]["counties"] = ["12075"]
    frozen = json.loads((ROOT / "docs" / "baseline" / "levy-scenario.json").read_text(encoding="utf-8"))
    got = ordinance(json.loads((DATA / "engine.json").read_text(encoding="utf-8")), seed)
    assert got == pytest.approx({s["id"]: s["scenario"] for s in frozen["sites"]}, abs=0.0015)
