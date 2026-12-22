"""What the yearly satellite data says about noise, and a monthly noise model that agrees with it."""
from __future__ import annotations

import numpy as np

from ml import trends

from .detect import covariance

YEARS = 13


def yearly_facts(arr: np.ndarray) -> dict:
    """Scatter of each lit cell around its own line, and how much of one year's residual carries into the next."""
    lit = trends.lit_mask(arr)
    cm = trends.common_mode(arr, lit)
    q = np.quantile(trends.residual_noise(arr, lit, cm), [0.25, 0.5, 0.75])
    return {"lit_cells": int(lit.sum()), "scatter_q25": float(q[0]), "scatter_median": float(q[1]), "scatter_q75": float(q[2]),
            "carry_over": trends.carry_over(arr, lit, cm)}


def to_years(n_years: int = YEARS) -> np.ndarray:
    """Matrix that averages 12 months into a year."""
    return np.kron(np.eye(n_years), np.full((1, 12), 1 / 12))


def fit(scatter_year: float, carry_over: float, scatter_month: float, taus=(2, 4, 6, 9, 12, 18, 24, 36, 60, 120)) -> dict:
    """Size and memory of the slow part so that yearly averages show the measured scatter and carry-over, given an assumed
    month-to-month scatter. The slow part includes real gradual change, so it overstates noise."""
    z = np.random.default_rng(3).standard_normal((YEARS, 40_000))
    a, best = to_years(), None
    m1, _ = trends._designs(YEARS, 3)
    for tau in taus:
        lo, hi = 0.0, 1.0
        for _ in range(25):                       # yearly scatter grows with the slow part, so bisect on its size
            mid = (lo + hi) / 2
            y = np.linalg.cholesky(a @ covariance(12 * YEARS, mid, tau, scatter_month) @ a.T + 1e-12 * np.eye(YEARS)) @ z
            got = np.median(np.sqrt(((m1 @ y) ** 2).sum(axis=0) / (YEARS - 2)))
            lo, hi = (mid, hi) if got < scatter_year else (lo, mid)
        c = trends._lag1(y)
        if best is None or abs(c - carry_over) < abs(best["carry_over"] - carry_over):
            best = {"slow": mid, "tau": float(tau), "scatter": scatter_month, "carry_over": c, "scatter_year": float(got)}
    return best
