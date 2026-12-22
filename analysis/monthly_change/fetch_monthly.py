"""Monthly medians of the same nightly product and quality filter as the yearly data. Run by a person signed in to Earth Engine:

    .venv/Scripts/python -m analysis.monthly_change.fetch_monthly PROJECT_ID      # fetches 2012-2024, one year at a time
    .venv/Scripts/python -m analysis.monthly_change.fetch_monthly                 # only reports on what is already there

NOT YET RUN: written 2026-12-21 without credentials. Files go to data_raw/ (git-ignored). The report gives the two numbers the
benchmark had to assume: how many months are missing, and how much a cell's light scatters from one month to the next.
"""
from __future__ import annotations

import sys

import numpy as np

from ingest import viirs_gee
from ingest.common import cache_path
from ml import trends
from pipeline import build, viirs_mode
from pipeline.config import load_region

MIN_NIGHTS = 4          # fewer clear nights than this and the month counts as missing


def path(grid, year):
    return cache_path(f"viirs_monthly_{grid.nx}x{grid.ny}_{year}.npz")


def fetch(grid, project: str):
    ee = viirs_gee._init(project)
    for year in viirs_mode.YEARS:
        if path(grid, year).exists():
            continue
        rad, n = [], []
        for m in range(1, 13):
            start = ee.Date.fromYMD(year, m, 1)
            col = (ee.ImageCollection(viirs_gee.COLLECTION).filterDate(start, start.advance(1, "month"))
                   .map(lambda img: img.select(viirs_gee.BAND).updateMask(img.select("Mandatory_Quality_Flag").eq(0))))
            img = col.median().rename("radiance").addBands(col.count().rename("n_clear")).unmask(0)
            arr = ee.data.computePixels({
                "expression": img, "fileFormat": "NUMPY_NDARRAY",
                "grid": {"dimensions": {"width": grid.nx, "height": grid.ny}, "crsCode": "EPSG:4326",
                         "affineTransform": {"scaleX": grid.res, "shearX": 0, "translateX": grid.west,
                                             "shearY": 0, "scaleY": -grid.res, "translateY": grid.north}}})
            rad.append(np.asarray(arr["radiance"], np.float32)), n.append(np.asarray(arr["n_clear"], np.int16))
        np.savez_compressed(path(grid, year), radiance=np.stack(rad), n_clear=np.stack(n))
        print(year, "saved")


def month_scatter(y: np.ndarray, valid: np.ndarray) -> np.ndarray:
    """Month-to-month scatter of each column of ln radiance y [months, cells]: the calendar-month averages are removed, then
    neighbouring months are compared, so the slow part mostly cancels. Months marked False in `valid` are not used."""
    z = np.where(valid, y, np.nan)
    for m in range(12):
        z[m::12] -= np.nanmean(z[m::12], axis=0)
    d = np.diff(z, axis=0)
    return 1.4826 * np.nanmedian(np.abs(d - np.nanmedian(d, axis=0)), axis=0) / np.sqrt(2)


def report(grid):
    data = [np.load(path(grid, y)) for y in viirs_mode.YEARS]
    rad, n = (np.concatenate([d[k] for d in data]) for k in ("radiance", "n_clear"))
    lit = np.median(rad, axis=0) > trends.LIT_NW
    # The same airglow fix as the yearly data, month by month: subtract the median of the darkest fifth of cells.
    med = np.median(rad, axis=0)
    rad = rad - np.median(rad[:, med <= np.quantile(med, 0.2)], axis=1)[:, None, None]
    valid = n[:, lit] >= MIN_NIGHTS
    y = np.log(np.maximum(rad[:, lit], trends.FLOOR))
    y -= np.median(y - y.mean(axis=0), axis=1)[:, None]
    q = np.quantile(month_scatter(y, valid), [0.25, 0.5, 0.75])
    print(f"lit cells {lit.sum()}; month-to-month scatter {q[1]:.1%} (middle half {q[0]:.1%} to {q[2]:.1%})")
    print("missing months by calendar month:", " ".join(f"{1 - valid[m::12].mean():.0%}" for m in range(12)))


if __name__ == "__main__":
    a15 = build.make_grids(load_region())[0]
    if len(sys.argv) > 1:
        fetch(a15, sys.argv[1])
    if all(path(a15, y).exists() for y in viirs_mode.YEARS):
        report(a15)
    else:
        print("no monthly data yet: pass your Earth Engine project id to fetch it")
