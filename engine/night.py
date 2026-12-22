"""When a zenith reading is a night-sky reading: Eastern time, Sun and Moon heights, and the plausible range.

Shared by the check on volunteers' own readings (ingest/sqm.py) and the check on public ones (pipeline/sanity.py).
"""
from __future__ import annotations

import datetime as dt
import math

READING = (14.0, 22.3)          # brighter than any city zenith; darker than a natural sky, so the meter was covered or clouded
SUN_MAX, MOON_MAX = -18, 0      # degrees: end of twilight, and the Moon down


def local_offset_h(utc: dt.datetime) -> int:
    """US Eastern offset: daylight time from the second Sunday of March to the first Sunday of November, 2 am local."""
    def sunday(month, nth):
        first = dt.datetime(utc.year, month, 1)
        return first + dt.timedelta(days=(6 - first.weekday()) % 7 + 7 * (nth - 1))
    start, end = sunday(3, 2) + dt.timedelta(hours=7), sunday(11, 1) + dt.timedelta(hours=6)
    return -4 if start <= utc.replace(tzinfo=None) < end else -5


def sun_moon_alt(utc: dt.datetime, lat: float, lon: float) -> tuple[float, float]:
    """Altitudes in degrees. The same low-precision formulae as web/src/shared/sky.ts (Sun ~0.01 deg, Moon ~0.3 deg)."""
    s, c = lambda d: math.sin(math.radians(d)), lambda d: math.cos(math.radians(d))
    d = utc.timestamp() / 86400 + 2440587.5 - 2451545.0
    T, eps, lst = d / 36525, 23.439 - 0.00000036 * d, 280.46061837 + 360.98564736629 * d + lon

    def alt(lam, beta):
        ra = math.degrees(math.atan2(s(lam) * c(eps) - math.tan(math.radians(beta)) * s(eps), c(lam)))
        dec = math.degrees(math.asin(s(beta) * c(eps) + c(beta) * s(eps) * s(lam)))
        return math.degrees(math.asin(s(lat) * s(dec) + c(lat) * c(dec) * c(lst - ra)))
    g = 357.529 + 0.98560028 * d
    sun = alt(280.459 + 0.98564736 * d + 1.915 * s(g) + 0.02 * s(2 * g), 0)
    moon = alt(218.32 + 481267.881 * T + 6.29 * s(135.0 + 477198.87 * T) - 1.27 * s(259.3 - 413335.36 * T) + 0.66 * s(235.7 + 890534.22 * T)
               + 0.21 * s(269.9 + 954397.74 * T) - 0.19 * s(357.5 + 35999.05 * T) - 0.11 * s(186.5 + 966404.03 * T),
               5.13 * s(93.3 + 483202.02 * T) + 0.28 * s(228.2 + 960400.89 * T) - 0.28 * s(318.3 + 6003.15 * T) - 0.17 * s(217.6 - 407332.21 * T))
    return sun, moon - 0.95 * c(moon)       # parallax
