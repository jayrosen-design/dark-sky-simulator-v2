"""Sky-quality-meter observations from volunteers and stations: check a CSV, say what was refused and why (JAY-35).

    python -m ingest.sqm data_private/sqm/my-readings.csv

Template and rules: docs/observing/ (sqm-template-v1.csv, README.md). Raw files stay in data_private/, which git ignores;
the summary written beside them leaves out anything the observer did not allow. Nothing here feeds the model's fit: these
readings are kept to test it (JAY-36).
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import math
import re
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

from engine.night import MOON_MAX, READING, SUN_MAX, local_offset_h, sun_moon_alt

ROOT = Path(__file__).resolve().parents[1]
VERSION = "1"
COLUMNS = ["template_version", "station", "instrument_model", "instrument_id", "utc", "local_time", "lat", "lon", "location_precision_m",
           "location_public", "reading", "units", "pointing", "cloud", "local_light", "reuse", "notes"]
MODELS = {"SQM-L", "SQM-LE", "SQM-LU", "SQM-LU-DL", "SQM-LR"}   # narrow-angle meters; the first SQM sees most of the sky and reads differently
CHOICES = {"location_public": {"exact", "1km", "county", "no"}, "reuse": {"open", "summary", "private"}}
MAX_PRECISION_M = 500           # the model's sky grid is coarser, but a looser position could fall in another cell
WINDOW_H = (1, 4)               # local hours the model's sky values describe (seed sqm_window)


def _number(row, key):
    try:
        v = float(row[key])
        return v if math.isfinite(v) else None
    except ValueError:
        return None


def check(row: dict) -> tuple[list[str], dict | None]:
    """(reasons to refuse it, cleaned reading). Every reason is given, so an observer can fix a file in one pass."""
    r = {k: (row.get(k) or "").strip() for k in COLUMNS}
    bad = [f"missing {k}" for k in COLUMNS if k not in ("notes", "units") and not r[k]]
    if r["template_version"] not in ("", VERSION):
        bad.append(f"template version {r['template_version']}, expected {VERSION}")
    if r["instrument_model"] and r["instrument_model"].upper() not in MODELS:
        bad.append("not a narrow-angle SQM")
    if not r["units"]:
        bad.append("units missing")
    elif r["units"].lower().replace("²", "2").replace("^", "").replace(" ", "") not in ("mag/arcsec2", "mpsas"):
        bad.append("units not mag/arcsec2")
    mag, lat, lon, prec = (_number(r, k) for k in ("reading", "lat", "lon", "location_precision_m"))
    bad += [f"{k} is not a number" for k, v in (("reading", mag), ("lat", lat), ("lon", lon), ("location_precision_m", prec)) if v is None and r[k]]
    if mag is not None and not READING[0] <= mag <= READING[1]:
        bad.append(f"reading outside {READING[0]:g}-{READING[1]:g}")
    here = lat is not None and lon is not None and 24 <= lat <= 31.1 and -87.7 <= lon <= -79.8
    if lat is not None and lon is not None and not here:
        bad.append("position not in Florida")
    if prec is not None and prec > MAX_PRECISION_M:
        bad.append(f"position looser than {MAX_PRECISION_M} m")
    bad += [f"{k} must be one of {', '.join(sorted(v))}" for k, v in CHOICES.items() if r[k] and r[k].lower() not in v]
    for key, want, why in (("pointing", "zenith", "not pointed at the zenith"), ("cloud", "clear", "cloud"), ("local_light", "none", "light nearby")):
        if r[key] and r[key].lower() != want:
            bad.append(why)
    t = None
    if r["utc"]:
        try:
            t = dt.datetime.fromisoformat(r["utc"].replace("Z", "+00:00"))
        except ValueError:
            bad.append("utc is not a date and time")
        if t is not None and t.tzinfo is None:
            bad, t = bad + ["utc has no time zone (end it with Z)"], None
    if t is not None:
        t = t.astimezone(dt.timezone.utc)
        local = t + dt.timedelta(hours=local_offset_h(t))
        m = re.fullmatch(r"(\d{1,2}):(\d{2})(?::\d{2})?", r["local_time"])
        if r["local_time"] and not m:
            bad.append("local_time is not HH:MM")
        elif m:
            off = abs(int(m[1]) * 60 + int(m[2]) - local.hour * 60 - local.minute)
            if min(off, 1440 - off) > 5:
                bad.append("utc and local_time disagree")
        if t > dt.datetime.now(dt.timezone.utc):
            bad.append("in the future")
        if here:
            sun, moon = sun_moon_alt(t, lat, lon)
            bad += ["twilight or daylight"] * (sun > SUN_MAX) + ["moon up"] * (moon > MOON_MAX)
    if bad:
        return bad, None
    return [], {**r, "reading": mag, "lat": lat, "lon": lon, "location_precision_m": prec, "utc": t.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "location_public": r["location_public"].lower(), "reuse": r["reuse"].lower(),
                "night": (local - dt.timedelta(hours=12)).date().isoformat(), "in_window": WINDOW_H[0] <= local.hour < WINDOW_H[1]}


def read(paths) -> tuple[list[dict], list[dict]]:
    """Accepted readings and refused rows (file, line, reasons). A repeat of the same meter and minute is refused, across files too."""
    ok, refused, seen = [], [], set()
    for p in paths:
        with open(p, encoding="utf-8-sig", newline="") as f:
            rd = csv.DictReader(f)
            missing = [c for c in COLUMNS if c not in (rd.fieldnames or [])]
            if missing:
                raise SystemExit(f"{Path(p).name}: not template version {VERSION}; missing columns: {', '.join(missing)}")
            for row in rd:
                bad, o = check(row)
                key = o and (o["instrument_id"].lower(), o["utc"][:16])
                if o and key in seen:
                    bad = ["duplicate"]
                if bad:
                    refused.append({"file": Path(p).name, "line": rd.line_num, "reasons": bad})
                else:
                    seen.add(key)
                    ok.append(o)
    return ok, refused


def summary(ok: list[dict]) -> list[dict]:
    """One row per station, only from readings whose observer allowed it, at the position they allowed. Each night counts once."""
    by = defaultdict(list)
    for o in ok:
        if o["reuse"] != "private" and o["location_public"] != "no":
            by[o["station"]].append(o)
    out = []
    for name, rows in sorted(by.items()):
        nights = defaultdict(list)
        for o in rows:
            nights[o["night"]].append(o["reading"])
        night = [statistics.median(v) for v in nights.values()]
        strict = max((o["location_public"] for o in rows), key=["exact", "1km", "county"].index)       # the most private choice wins
        lat, lon = statistics.median(o["lat"] for o in rows), statistics.median(o["lon"] for o in rows)
        pos = {"exact": [round(lat, 5), round(lon, 5)], "1km": [round(lat, 2), round(lon, 2)], "county": None}[strict]
        out.append({"station": name, "position": pos, "position_shared_as": strict, "readings": len(rows), "nights": len(night),
                    "in_01_04_window": sum(o["in_window"] for o in rows), "median_mag": round(statistics.median(night), 2),
                    "darkest_night": round(max(night), 2), "brightest_night": round(min(night), 2), "first": min(nights), "last": max(nights)})
    return out


def main(paths):
    files = [Path(p).resolve() for p in paths]
    if not files:
        raise SystemExit(__doc__)
    if any((ROOT / "web") in p.parents for p in files):
        raise SystemExit("Keep raw readings out of web/: everything there is published. Use data_private/sqm/.")
    ok, refused = read(files)
    rep = {"template_version": VERSION, "accepted": len(ok), "refused": len(refused),
           "reasons": dict(Counter(x for r in refused for x in r["reasons"]).most_common()), "refused_rows": refused,
           "summary_draft": summary(ok), "note": "Draft. Publish the summary only after the observers and the project lead approve it. Not used in the model's fit."}
    out = files[0].with_suffix(".report.json")
    out.write_text(json.dumps(rep, indent=1), encoding="utf-8")
    print(f"{len(ok)} accepted, {len(refused)} refused")
    for why, n in rep["reasons"].items():
        print(f"  {n:4d}  {why}")
    print(f"Report: {out}")


if __name__ == "__main__":
    main(sys.argv[1:])
