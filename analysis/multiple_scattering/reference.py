"""Answers the Monte Carlo is checked against, all computed without random numbers."""
from __future__ import annotations

import numpy as np

from engine import garstang as G

from .montecarlo import EDGES_KM, TOP_M, emission, layers


def path_depths(d_m, h, atm, radius, n=100):
    """Air and aerosol optical depth from the lamp to altitude h above a point d_m away, and the angles that path makes.

    Returns (air depth, aerosol depth, length, cos of the zenith angle at the lamp, cos of the angle to the vertical over the observer).
    """
    a = d_m / radius
    x, z = radius * np.sin(a), (radius + h) - radius * np.cos(a)      # from the lamp, with "up" as the observer has it
    r = np.hypot(x, z)
    cos_lamp = (z * np.cos(a) - x * np.sin(a)) / r
    u = (np.arange(n) + 0.5) / n                                      # points go as u^2: most of the haze is near the lamp
    along = r[:, None] * u**2
    rise = along**2 + 2 * radius * along * cos_lamp[:, None]
    br, bm = layers(np.maximum(0.0, rise / (np.sqrt(radius**2 + rise) + radius)), atm)
    return (br * 2 * u).mean(1) * r, (bm * 2 * u).mean(1) * r, r, cos_lamp, z / r


def first_order(d_km, atm, radius=G.EARTH_RADIUS_M, published_double=False):
    """Single-scattering zenith luminance (cd m^-2 per lm), both terms, with the lamp's own horizon and true slant paths.

    Differs from engine/garstang.py only in the Earth's curvature. There the lamp's zenith angle and air mass use h + D^2/2R, which is
    the height over the lamp's level as the observer sees it. A lamp lights the sky relative to its own horizon: h - D^2/2R.
    published_double multiplies the light reaching each point by Garstang's (1989) double-scattering factor, eq. 20 of
    Cinzano, Falchi & Elvidge (2000): 1 + aerosol depth + air depth / 3 along the path from the lamp.
    """
    h = np.concatenate([[0.0], np.geomspace(0.01, TOP_M, 500)])
    out = []
    for d in np.atleast_1d(d_km) * 1000.0:
        tr, tm, r, cos_lamp, cos_up = path_depths(d, h, atm, radius)
        light = np.where(cos_lamp > 0, emission(np.clip(cos_lamp, 0, 1)), 0.0) * np.exp(-tr - tm) / r**2
        if published_double:
            light = light * (1 + tm + tr / 3)
        br, bm = layers(h, atm)
        down = (br * G.rayleigh_phase(cos_up) + bm * G.hg_phase(-cos_up, atm.hg_g)) * np.exp(-G._vertical_tau(h, atm))
        out.append(np.trapezoid(light * down, h, axis=1))
    return np.array(out).T


def ring_mean(f, points=12):
    """Area-weighted mean over each Monte Carlo ring of f(km) -> (2, n), so a ring is compared with a ring."""
    u = (np.arange(points) + 0.5) / points
    a, b = EDGES_KM[:-1, None] ** 2, EDGES_KM[1:, None] ** 2
    return f(np.sqrt(a + (b - a) * u).ravel()).reshape(2, -1, points).mean(-1)


def whole_plane(atm, orders=4, nz=600, nmu=48):
    """Zenith luminance under ground that glows evenly, by order of scattering: (2, orders).

    This is the ring score summed over all distances, solved layer by layer instead of photon by photon (successive orders of
    scattering, flat Earth). It is the check on the second and later orders, which the single-scattering integral says nothing about.
    """
    u, wu = np.polynomial.legendre.leggauss(nmu)
    u, wu = (u + 1) / 2, wu / 2
    mu, wmu = u**3, 3 * u**2 * wu                                     # crowded toward the horizon, where the light is
    both, wboth = np.concatenate([mu, -mu]), np.concatenate([wmu, wmu])
    pl = np.polynomial.legendre.legvander(np.append(both, -1.0), 80)
    hg = pl * ((2 * np.arange(81) + 1) * atm.hg_g ** np.arange(81)) @ pl[:-1].T / 2
    ray = (1 + 0.5 * np.outer(pl[:, 2], pl[:-1, 2])) / 2
    z = np.concatenate([[0.0], np.geomspace(0.01, TOP_M, nz)])
    br, bm = (x[:, None] for x in layers(z, atm))
    tau = G._vertical_tau(z, atm)
    fade = np.exp(-np.diff(tau)[:, None] / mu)
    out = []
    for glow in emission(mu) / mu:
        light = np.hstack([glow * np.exp(-tau[:, None] / mu), np.zeros((len(z), nmu))])
        row = []
        for _ in range(orders):
            src = ((light * wboth) @ ray.T * br + (light * wboth) @ hg.T * bm) / (br + bm)     # per unit optical depth
            row.append(np.trapezoid(src[:, -1] * np.exp(-tau), tau))
            mid = (src[1:, :-1] + src[:-1, :-1]) / 2
            light = np.zeros_like(light)
            for i in range(len(z) - 1):
                light[i + 1, :nmu] = light[i, :nmu] * fade[i] + mid[i, :nmu] * (1 - fade[i])
            for i in range(len(z) - 2, -1, -1):
                light[i, nmu:] = light[i + 1, nmu:] * fade[i] + mid[i, nmu:] * (1 - fade[i])
        out.append(row)
    return np.array(out)
