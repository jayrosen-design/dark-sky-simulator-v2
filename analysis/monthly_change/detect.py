"""A monthly test for drops in satellite radiance (JAY-39). Separate experiment: the app does not use it.

ln radiance of one cell = level + straight trend + seasonal cycle + noise, and possibly a step down at an unknown month.
The noise has two parts: a slow one that wanders from year to year (measured from the yearly data, see noise.fit) and
month-to-month scatter. Months without enough clear nights are left out, never filled in.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.linalg import solve_triangular

EDGE = 12          # months needed on each side of a step; with fewer, a season can pass for a step
MIN_VALID = 8      # clear months needed among them


def covariance(n: int, slow: float, tau: float, scatter: float) -> np.ndarray:
    """Noise covariance over n months: a slow part of size `slow` that fades over `tau` months, plus monthly `scatter`."""
    t = np.arange(n)
    return slow**2 * np.exp(-np.abs(t[:, None] - t[None]) / tau) + scatter**2 * np.eye(n)


def baseline(n: int, period: int = 12) -> np.ndarray:
    """Columns every series is allowed: level, trend and (monthly data) two seasonal harmonics."""
    t = np.arange(n, dtype=float)
    cols = [np.ones(n), (t - t.mean()) / n]
    if period > 1:
        cols += [f(2 * np.pi * h * t / period) for h in (1, 2) for f in (np.sin, np.cos)]
    return np.column_stack(cols)


def splits(valid: np.ndarray, edge: int = EDGE, need: int = MIN_VALID, window=None) -> np.ndarray:
    """Months a step may start in: `need` clear months within the `edge` months on each side, inside `window` if a date is known."""
    n = len(valid)
    ks = [k for k in range(edge, n - edge + 1) if valid[k - edge:k].sum() >= need and valid[k:k + edge].sum() >= need]
    return np.array([k for k in ks if window is None or window[0] <= k <= window[1]], dtype=int)


def scan(y: np.ndarray, valid: np.ndarray, cov: np.ndarray, x: np.ndarray, ks: np.ndarray):
    """t statistic and size of a step at each month in `ks`, for the columns of y [n, m]. The noise's shape is given; its size is
    estimated from each series. Returns (t [k, m], step in ln radiance [k, m])."""
    low = np.linalg.cholesky(cov[np.ix_(valid, valid)])
    w = solve_triangular(low, np.eye(len(low)), lower=True)                 # whitening
    xw = w @ x[valid]
    fit = np.linalg.solve(xw.T @ xw, xw.T)                                  # level, trend and season
    step = w @ (np.arange(len(valid))[:, None] >= ks).astype(float)[valid]
    yw = w @ y[valid]
    ry, rs = yw - xw @ (fit @ yw), step - xw @ (fit @ step)
    ss = (rs**2).sum(axis=0)[:, None]
    d = rs.T @ ry / ss
    dof = valid.sum() - x.shape[1] - 1
    s2 = np.maximum(((ry**2).sum(axis=0) - d**2 * ss) / dof, 1e-12)
    return d * np.sqrt(ss / s2), d


def deepest(t: np.ndarray, d: np.ndarray):
    """The most significant drop of each series: (t, step, index into ks)."""
    i = t.argmin(axis=0)
    j = np.arange(t.shape[1])
    return t[i, j], d[i, j], i


@dataclass
class Verdict:
    result: str                    # "drop" | "no drop found" | "unknown"
    why: str
    month: int | None = None       # first month of the lower level
    months: tuple | None = None    # months nearly as likely
    change_pct: float | None = None


def verdict(y: np.ndarray, valid: np.ndarray, cov: np.ndarray, threshold: float, window=None, min_drop: float = 0.20,
            max_spread: int = 24) -> Verdict:
    """One series, in words. A drop says that light went down, not why. "No drop found" is not "nothing changed"."""
    ks = splits(valid, window=window)
    if window is not None and len(ks) < window[1] - window[0] + 1:
        return Verdict("unknown", "too few clear months around the date given")
    if len(ks) < EDGE:
        return Verdict("unknown", "too few clear months to test")
    t, d = scan(y[:, None], valid, cov, baseline(len(y)), ks)
    t0, d0, i = (float(v[0]) for v in deepest(t, d))
    if t0 > threshold:
        return Verdict("no drop found", "within what noise does by itself")
    pct = (np.exp(d0) - 1) * 100
    if pct > -min_drop * 100:
        return Verdict("no drop found", f"a dip of {-pct:.0f}%, smaller than the {min_drop:.0%} this test reports")
    near = ks[t[:, 0] <= t0 + 1.0]
    if near.max() - near.min() > max_spread:
        return Verdict("unknown", "light went down, but the timing can't be pinned to two years", change_pct=round(pct, 1))
    return Verdict("drop", "larger than noise does by itself", int(ks[int(i)]), (int(near.min()), int(near.max())), round(pct, 1))
