"""v2.0 sanity check (PRD 0A.2 Calibration row, 0A.4 week of 2026-10-18): compare the uncalibrated baseline with
public points. This is not calibration: no fit uses these points, and every output keeps its badge.

Globe at Night: SQM readings are compared directly; naked-eye limiting magnitudes (LM 1-7, star-chart method)
are converted to zenith sky brightness by inverting NELM = 7.93 - 5 log10(10^(4.316 - SQM/5) + 1). Most GaN
entries are taken 20:00-22:00, before commercial lights go off, so they should read brighter than the model's
01:00-04:00 SQM window. Reports made in daylight or twilight, with the Moon up, or outside what a zenith can read are left
out: they pass the same rules as the project's own readings (ingest/sqm.py).
"""
from __future__ import annotations

import datetime as dt
import math
from collections import Counter

import numpy as np

from engine import bortle
from engine.grid import sample_bilinear
from engine.night import MOON_MAX, READING, SUN_MAX, local_offset_h, sun_moon_alt


def sqm_from_nelm(nelm: float) -> float | None:
    x = 10 ** ((7.93 - nelm) / 5) - 1
    if x <= 0:
        return None
    return 5 * (4.316 - math.log10(x))


NEAR_KM = 5.0


def _place(r):
    """Readings within about a kilometer of each other count as one place."""
    return round(r["lat"], 2), round(r["lon"], 2)


def sqm_near(gan_rows, lat, lon, km=NEAR_KM):
    """The meter readings within `km` of a named site, or None: most sites have few or none, and the app says so."""
    near = [o for o in gan_rows if o["kind"] == "sqm" and
            math.hypot((o["lat"] - lat) * 111.2, (o["lon"] - lon) * 111.2 * math.cos(math.radians(lat))) <= km]
    if not near:
        return None
    return {"km": km, "n": len(near), "places": len({_place(o) for o in near}),
            "first": min(o["date"] for o in near), "last": max(o["date"] for o in near),
            "median_obs": round(float(np.median([o["obs_mag"] for o in near])), 2),
            "median_residual": round(float(np.median([o["residual"] for o in near])), 2)}


def refusal(r):
    """Why a public report can't be a reading of the night sky, or None."""
    if not (r["date"] and r["time"]):
        return "no time given"
    local = dt.datetime.fromisoformat(f"{r['date']}T{r['time'][:5].zfill(5)}").replace(tzinfo=dt.timezone.utc)
    sun, moon = sun_moon_alt(local - dt.timedelta(hours=local_offset_h(local + dt.timedelta(hours=5))), r["lat"], r["lon"])
    if sun > SUN_MAX:
        return "daylight or twilight"
    if moon > MOON_MAX:
        return "the Moon up"
    if r["sqm"] and not READING[0] <= r["sqm"] <= READING[1]:
        return "an impossible reading"
    return None


def globe_at_night(grid, L15, natural_mag, rows):
    out, refused, refused_sqm = [], Counter(), Counter()
    for r in rows:
        if r["cloud"] and r["cloud"].lower() not in ("clear", "0", ""):
            continue
        why = refusal(r) if r["sqm"] or r["limiting_mag"] else None
        if why:
            refused[why] += 1
            refused_sqm[why] += bool(r["sqm"])
            continue
        model = float(bortle.total_mag(sample_bilinear(grid, L15, r["lon"], r["lat"])[0], natural_mag))
        if r["sqm"]:
            obs, kind = r["sqm"], "sqm"
        elif r["limiting_mag"]:
            obs, kind = sqm_from_nelm(r["limiting_mag"]), "nelm"
            if obs is None:
                continue
        else:
            continue
        out.append({**r, "kind": kind, "obs_mag": round(obs, 2), "model_mag": round(model, 2), "residual": round(model - obs, 2)})
    def stats(rows):
        res = np.array([o["residual"] for o in rows])
        if not len(res):
            return None, None
        med = float(np.median(res))
        return med, float(np.median(np.abs(res - med)))
    sqm_rows = [o for o in out if o["kind"] == "sqm"]
    late = [o for o in sqm_rows if o["time"] and int(o["time"][:2]) < 5]
    med, mad = stats(out)
    med_sqm, mad_sqm = stats(sqm_rows)
    # Repeat readings at one spot are not independent of each other, so also give each place one vote.
    places: dict = {}
    for o in sqm_rows:
        places.setdefault(_place(o), []).append(o["residual"])
    dates = sorted(o["date"] for o in sqm_rows if o["date"])
    summary = {"n": len(out), "n_sqm": len(sqm_rows), "refused": dict(refused.most_common()), "refused_sqm": dict((+refused_sqm).most_common()), "median_residual": med, "mad": mad,
               "median_residual_sqm": med_sqm, "mad_sqm": mad_sqm,
               "n_sqm_late": len(late), "median_residual_sqm_late": stats(late)[0],
               "sqm_places": len(places), "sqm_most_at_one_place": max((len(v) for v in places.values()), default=0),
               "median_residual_by_place": float(np.median([np.median(v) for v in places.values()])) if places else None,
               "sqm_first": dates[0] if dates else None, "sqm_last": dates[-1] if dates else None}
    return out, summary


def write_markdown(path, site_rows, anchor, gan_rows, gan_summary, gan_files):
    lines = [
        "# v2.0 sanity check",
        "",
        "*Generated by `python -m pipeline.build`. These comparisons check plausibility; they are not a calibration "
        "(PRD 0A.2). Every skyglow output stays labeled \"uncalibrated planning projection\".*",
        "",
        "## Corpus site values (PRD 6.5, which credits Clear Dark Sky and IDA; no published reading found)",
        "",
        f"One global flux scale (alpha = {anchor['alpha']:.3f}) is fitted to these ten values; RMSE {anchor['rmse_mag']:.2f} mag.",
        "Positions were checked against published sources on 2026-12-21 (docs/adr/0017-reference-site-positions.md). No published reading was found behind any corpus value.",
        "",
        "The last column is how much the modeled sky varies across the cells next to the site (about 0.4 km each way): a large value means a small position error matters.",
        "",
        "| Site | Corpus mag | Model mag | Residual | Varies nearby |",
        "| --- | --- | --- | --- | --- |",
    ]
    for s in site_rows:
        lines.append(f"| {s['name']} | {s['seed_mag']:.2f} | {s['model_mag']:.2f} | {s['residual']:+.2f} | {s['nearby_spread']:.2f} |")
    lines += ["", "## Globe at Night (not used in any fit)", ""]
    if not gan_summary["n"]:
        lines.append("No clear-sky Globe at Night observations fall inside the Module A grid.")
    else:
        lines += [
            f"{gan_summary['n']} clear-sky observations inside the Module A grid ({gan_summary['n_sqm']} with an SQM reading) from "
            f"{len(gan_files)} yearly files.",
            "",
            "Left out by the rules the project's own readings must pass (Sun at least 18 degrees down, Moon down, 14 to 22.3 mag/arcsec²): "
            + ", ".join(f"{n} with {k}" for k, n in gan_summary["refused"].items())
            + f". {sum(gan_summary['refused_sqm'].values())} of them had an SQM reading.",
            "",
            f"- **SQM readings** (instrumented, the meaningful comparison): median residual (model - observed) "
            f"{gan_summary['median_residual_sqm']:+.2f} mag, median absolute deviation {gan_summary['mad_sqm']:.2f} mag; "
            f"{gan_summary['n_sqm_late']} readings taken 00:00-05:00 have median residual {gan_summary['median_residual_sqm_late']:+.2f} mag.",
            f"- **Where they come from**: {gan_summary['sqm_places']} places (within about 1 km), {gan_summary['sqm_first']} to "
            f"{gan_summary['sqm_last']}; {gan_summary['sqm_most_at_one_place']} of the {gan_summary['n_sqm']} are from one place. "
            f"With one vote per place the median residual is {gan_summary['median_residual_by_place']:+.2f} mag.",
            f"- **All observations** including naked-eye limiting magnitudes: median residual {gan_summary['median_residual']:+.2f} mag, "
            f"median absolute deviation {gan_summary['mad']:.2f} mag.",
            "",
            "A positive residual means the model is darker than the observation. Evening naked-eye estimates are coarse "
            "(one-magnitude chart steps map to 0.5-1.5 mag/arcsec²) and taken before curfews, so a positive bias is expected.",
            "",
            "| Date | Lat | Lon | Type | Observed | Model | Residual |",
            "| --- | --- | --- | --- | --- | --- | --- |",
        ]
        for o in sorted(gan_rows, key=lambda x: x["date"] or ""):
            lines.append(f"| {o['date']} {o['time']} | {o['lat']:.3f} | {o['lon']:.3f} | {o['kind']} "
                         f"{'LM ' + str(int(o['limiting_mag'])) if o['kind'] == 'nelm' else ''} | {o['obs_mag']:.2f} | {o['model_mag']:.2f} | {o['residual']:+.2f} |")
    lines += ["", "Not yet compared: Clear Dark Sky chart pages and SQM figures inside IDA applications (research prompt S1 compiles them).", ""]
    path.write_text("\n".join(lines), encoding="utf-8")
