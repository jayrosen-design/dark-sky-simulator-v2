"""JAY-35: sky-meter readings are checked, counted and kept private. All readings here are made up."""
import csv
import datetime as dt
import json
from pathlib import Path

import pytest

from ingest import sqm

ROOT = Path(__file__).resolve().parents[1]
GOOD = {"template_version": "1", "station": "Field A", "instrument_model": "SQM-L", "instrument_id": "T-1", "utc": "2026-12-11T07:30:00Z", "local_time": "02:30",
        "lat": "29.41234", "lon": "-82.58765", "location_precision_m": "10", "location_public": "1km", "reading": "21.30", "units": "mag/arcsec2",
        "pointing": "zenith", "cloud": "clear", "local_light": "none", "reuse": "summary", "notes": ""}


def write(path, rows):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, sqm.COLUMNS)
        w.writeheader()
        w.writerows(rows)
    return path


@pytest.mark.parametrize("change, reason", [
    ({"units": ""}, "units missing"),
    ({"units": "cd/m2"}, "units not mag/arcsec2"),
    ({"instrument_model": "SQM"}, "not a narrow-angle SQM"),
    ({"instrument_model": "Phone app"}, "not a narrow-angle SQM"),
    ({"instrument_id": ""}, "missing instrument_id"),
    ({"reading": "23.4"}, "reading outside 14-22.3"),
    ({"reading": "dark"}, "reading is not a number"),
    ({"utc": "2026-12-11T07:30:00"}, "utc has no time zone (end it with Z)"),
    ({"utc": "2026-12-11T02:30:00Z"}, "utc and local_time disagree"),              # local time typed as UTC
    ({"utc": "2026-12-11T06:30:00Z"}, "utc and local_time disagree"),              # summer offset used in winter
    ({"utc": "2026-12-11 half past two"}, "utc is not a date and time"),
    ({"utc": "2099-12-11T07:30:00Z"}, "in the future"),
    ({"utc": "2026-12-11T11:20:00Z", "local_time": "06:20"}, "twilight or daylight"),
    ({"utc": "2026-11-24T07:30:00Z"}, "moon up"),                                  # full moon
    ({"cloud": "partly"}, "cloud"),
    ({"local_light": "porch light"}, "light nearby"),
    ({"pointing": "horizon"}, "not pointed at the zenith"),
    ({"location_precision_m": "5000"}, "position looser than 500 m"),
    ({"lat": "82.59", "lon": "-29.4"}, "position not in Florida"),                 # swapped
    ({"reuse": "ask me"}, "reuse must be one of open, private, summary"),
    ({"template_version": "2"}, "template version 2, expected 1"),
])
def test_each_problem_is_refused_with_its_reason(change, reason):
    assert sqm.check(GOOD)[0] == []
    bad, o = sqm.check(GOOD | change)
    assert reason in bad and o is None


def test_every_reason_is_reported_at_once():
    assert len(sqm.check(GOOD | {"units": "", "cloud": "overcast", "pointing": "north"})[0]) == 3


def test_daylight_time_changes_on_the_right_sundays():
    at = lambda s: sqm.local_offset_h(dt.datetime.fromisoformat(s + "+00:00"))
    assert [at("2027-03-14T06:59"), at("2027-03-14T07:00"), at("2027-11-07T05:59"), at("2027-11-07T06:00")] == [-5, -4, -4, -5]


def test_sun_and_moon_match_the_app():
    for t, sun, moon in (("2027-02-07T07:30", -61.946, -65.737), ("2027-01-22T07:30", -63.637, 62.117), ("2027-06-19T03:00", -25.833, 21.628)):   # from web/src/shared/sky.ts
        assert sqm.sun_moon_alt(dt.datetime.fromisoformat(t + "+00:00"), 29.4, -82.59) == pytest.approx((sun, moon), abs=0.01)


def test_counts_duplicates_and_privacy(tmp_path):
    a = write(tmp_path / "a.csv", [GOOD, GOOD | {"utc": "2026-12-11T07:31:00Z", "local_time": "02:31", "reading": "21.40"}, GOOD | {"reading": "21.99"},
                                   GOOD | {"utc": "2026-12-12T07:30:00Z", "reading": "20.90"}, GOOD | {"cloud": "overcast"}])
    b = write(tmp_path / "b.csv", [GOOD, GOOD | {"station": "Secret", "instrument_id": "T-2", "location_public": "no"},
                                   GOOD | {"station": "Mine", "instrument_id": "T-3", "reuse": "private"},
                                   GOOD | {"station": "Late", "instrument_id": "T-4", "utc": "2026-12-11T03:30:00Z", "local_time": "22:30", "location_public": "county"}])
    sqm.main([a, b])
    rep = json.loads((tmp_path / "a.report.json").read_text(encoding="utf-8"))
    assert (rep["accepted"], rep["refused"], rep["reasons"]) == (6, 3, {"duplicate": 2, "cloud": 1})
    s = {x["station"]: x for x in rep["summary_draft"]}
    assert set(s) == {"Field A", "Late"}                                           # neither private choice appears
    assert s["Field A"]["position"] == [29.41, -82.59] and s["Late"]["position"] is None
    assert (s["Field A"]["readings"], s["Field A"]["nights"], s["Field A"]["median_mag"]) == (3, 2, 21.12)      # each night counts once: 21.35 and 20.90
    assert (s["Field A"]["in_01_04_window"], s["Late"]["in_01_04_window"]) == (3, 0)


def test_template_is_valid_and_raw_files_stay_out_of_the_site(tmp_path):
    ok, refused = sqm.read([ROOT / "docs" / "observing" / "sqm-template-v1.csv"])
    assert len(ok) == 1 and not refused
    with pytest.raises(SystemExit, match="out of web/"):
        sqm.main([ROOT / "web" / "public" / "readings.csv"])
    assert "data_private/" in (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()


def test_the_fit_never_reads_these_observations():
    for f in ("pipeline/build.py", "pipeline/sanity.py", "ingest/globe_at_night.py"):
        text = (ROOT / f).read_text(encoding="utf-8")
        assert "ingest.sqm" not in text and "import sqm" not in text and "data_private" not in text, f
