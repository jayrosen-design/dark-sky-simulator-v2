"""Monte Carlo of light from one ground lamp through the app's atmosphere, scored by order of scattering (JAY-180).

Photons leave a point on the ground and scatter until they escape or land. At every possible collision the light that would go
straight down is added to the ring of ground below it, so every observer at that distance looking at the zenith is counted at
once and nothing has to hit a detector. The medium, phase functions and emission are the ones in engine/garstang.py.
"""
from __future__ import annotations

import numpy as np

from engine import garstang as G

TERMS = ("direct", "reflected")
TOP_M = 40_000.0                                # engine/garstang.py integrates to this altitude
FLAT_M = 1e10                                   # an Earth this big is flat, so one code path serves both shapes
ORDERS = 6                                      # the last one holds every higher order too
RING_KM = 10.0 ** (np.arange(-13, 21) / 10)      # 0.05 to 100 km, ten to a decade
EDGES_KM = np.append(RING_KM, 10**2.1) * 10**-0.05


def layers(h, atm):
    """Scattering coefficients of air and aerosol at altitude h (m^-1)."""
    return atm.beta_r0 * np.exp(-h / G.RAYLEIGH_SCALE_H_M), atm.beta_m0 * np.exp(-h / G.AEROSOL_SCALE_H_M)


def emission(mu):
    """Intensity of each term (cd per lm) at zenith-angle cosine mu."""
    return np.stack([0.554 * np.arccos(mu) ** 4 / (2 * np.pi), mu / np.pi])


def turn(d, cos_a, rng):
    """Rotate directions d by the angle whose cosine is cos_a, about a random azimuth."""
    phi = 2 * np.pi * rng.random(len(d))
    side = np.where(np.abs(d[:, 2:]) < 0.9, [[0.0, 0.0, 1.0]], [[1.0, 0.0, 0.0]])
    a = np.cross(d, side)
    a /= np.linalg.norm(a, axis=1, keepdims=True)
    b = np.cross(d, a)
    sin_a = np.sqrt(np.maximum(0.0, 1 - cos_a**2))
    out = d * cos_a[:, None] + a * (sin_a * np.cos(phi))[:, None] + b * (sin_a * np.sin(phi))[:, None]
    return out / np.linalg.norm(out, axis=1, keepdims=True)


def scatter_angle(is_aerosol, g, rng):
    """Cosine of the scattering angle, drawn from Henyey-Greenstein or Rayleigh."""
    x = rng.random(len(is_aerosol))
    hg = (1 + g**2 - ((1 - g**2) / (1 - g + 2 * g * x)) ** 2) / (2 * g)
    q = 4 * x - 2
    c = np.cbrt(q + np.sqrt(q**2 + 1))
    return np.clip(np.where(is_aerosol, hg, c - 1 / c), -1.0, 1.0)


def simulate(atm, n, seed, radius=G.EARTH_RADIUS_M, albedo=0.15):
    """Follow n photons. Returns (score, fate).

    score[term, touched ground, order - 1, ring] is lumen-normalized light sent straight down, summed over the ring; divide by
    ring_area() for cd m^-2 per lm. Rings 0 and -1 catch everything nearer and farther than EDGES_KM.
    fate is the light per term that escaped, and that the ground absorbed.
    """
    rng = np.random.default_rng(seed)
    rings = len(EDGES_KM) + 1
    score = np.zeros((2, 2, ORDERS, rings))
    fate = {"escaped": np.zeros(2), "absorbed": np.zeros(2)}
    # Emission angles are drawn evenly in cos(theta), which favors the horizon, so one set of photons serves both terms.
    mu = rng.random(n)
    w = 2 * np.pi * emission(mu) / n
    pos = np.zeros((n, 3))
    d = np.stack([np.sqrt(1 - mu**2), np.zeros(n), mu], axis=1)
    order, touched = np.zeros(n, int), np.zeros(n, int)

    def altitude(p):
        rr = np.sqrt(p[:, 0]**2 + p[:, 1]**2 + (p[:, 2] + radius)**2)
        up = (p + [0.0, 0.0, radius]) / rr[:, None]
        return np.maximum(0.0, ((p**2).sum(1) + 2 * p[:, 2] * radius) / (rr + radius)), up

    while len(order):
        h, up = altitude(pos)
        mu = (d * up).sum(1)
        # Woodcock tracking: draw steps at the densest air on the way, then keep each collision with the true/densest ratio.
        lowest = np.where(mu >= 0, h, np.maximum(0.0, (radius + h) * np.sqrt(np.maximum(0.0, 1 - mu**2)) - radius))
        densest = sum(layers(lowest, atm))
        step = rng.exponential(size=len(h)) / densest
        disc = ((radius + h) * mu) ** 2 - h * (2 * radius + h)
        down = (mu < 0) & (disc > 0)
        to_ground = np.full(len(h), np.inf)
        to_ground[down] = (h * (2 * radius + h))[down] / (np.sqrt(disc[down]) - ((radius + h) * mu)[down])
        landed = step >= to_ground
        pos = pos + d * np.minimum(step, to_ground)[:, None]
        h, up = altitude(pos)
        gone = ~landed & (h > TOP_M)
        fate["escaped"] += w[:, gone].sum(1)
        air = ~landed & ~gone

        br, bm = layers(h, atm)
        cos_down = -(d * up).sum(1)
        sent_down = (br * G.rayleigh_phase(cos_down) + bm * G.hg_phase(cos_down, atm.hg_g)) / densest * np.exp(-G._vertical_tau(h, atm))
        sent_down /= (1 + h / radius) ** 2                       # on a round Earth there is more air above a ring than ground in it
        km = radius * np.arctan2(np.hypot(pos[:, 0], pos[:, 1]), pos[:, 2] + radius) / 1000
        cell = (touched * ORDERS + np.minimum(order, ORDERS - 1)) * rings + np.searchsorted(EDGES_KM, km)
        for t in range(2):
            score[t] += np.bincount(cell[air], (w[t] * sent_down)[air], minlength=2 * ORDERS * rings).reshape(2, ORDERS, rings)

        hit = air & (rng.random(len(h)) < (br + bm) / densest)
        d[hit] = turn(d[hit], scatter_angle(rng.random(hit.sum()) < bm[hit] / (br + bm)[hit], atm.hg_g, rng), rng)
        order[hit] += 1

        fate["absorbed"] += (1 - albedo) * w[:, landed].sum(1)
        w[:, landed] *= albedo
        d[landed] = turn(up[landed], np.sqrt(rng.random(landed.sum())), rng)       # Lambertian ground
        touched[landed] = 1
        alive = ~gone & ~(landed & (albedo == 0))
        pos, d, w, order, touched = pos[alive], d[alive], w[:, alive], order[alive], touched[alive]
    return score, fate


def ring_area(radius=G.EARTH_RADIUS_M):
    """Ground area of each ring between EDGES_KM (m^2)."""
    a = EDGES_KM * 1000 / radius
    return 4 * np.pi * radius**2 * np.diff(np.sin(a / 2) ** 2)
