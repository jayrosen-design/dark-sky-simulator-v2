"""The calibration benchmark (JAY-36): it cannot leak, it refuses when there is too little data, and it changes nothing. All readings here are made up."""
import csv
import datetime as dt
import json
import re
import shutil
import sys
from pathlib import Path

import numpy as np
import pytest

from analysis.calibration import benchmark as B
from engine.bortle import mag_from_luminance
from engine.grid import sample_bilinear
from engine.night import sun_moon_alt
from ingest import sqm

ROOT = Path(__file__).resolve().parents[1]
MODEL = B.load_model()
SITES = {"Alachua": [(29.6516, -82.3248), (29.646, -82.606), (29.827, -82.597), (29.530, -82.519), (29.592, -82.087), (29.791, -82.494)],
         "Levy": [(29.475, -82.860), (29.448, -82.642), (29.387, -82.447), (29.146, -83.035), (29.402, -82.586), (29.035, -82.700)]}
SPOTS = [s for v in SITES.values() for s in v]
DARK = [d for d in (dt.date(2025, 9, 1) + dt.timedelta(days=k) for k in range(270))         # nights with the Moon well down at 07:00 UTC
        if sun_moon_alt(dt.datetime(d.year, d.month, d.day, 7, tzinfo=dt.timezone.utc) + dt.timedelta(days=1), 29.5, -82.5)[1] < -5]


def campaign(seed=0, scale=1.0, place_noise=0.0, night_noise=0.0, spots=SPOTS, nights=9, dark=DARK, **change):
    """Readings from a made-up sky: the model with its artificial light scaled, plus an error per place and one per night."""
    rng, rows = np.random.default_rng(seed), []
    for k, (lat, lon) in enumerate(spots):
        light = scale * sample_bilinear(MODEL.grid, MODEL.light, lon, lat)[0]
        off = rng.normal(0, place_noise)
        for i in sorted(rng.choice(len(dark), nights, replace=False)):
            rows.append({"station": f"Site {k}", "lat": lat, "lon": lon, "night": dark[i].isoformat(), "in_window": True, "location_public": "exact", "reuse": "open",
                         "reading": round(float(mag_from_luminance(light + MODEL.natural)) + off + rng.normal(0, night_noise), 2)} | change)
    return rows


def judge(readings):
    return B.evaluate(B.gather(readings, MODEL)[0], MODEL.natural)


def write(path, readings):
    """The same readings as a file an observer would send."""
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, sqm.COLUMNS)
        w.writeheader()
        for o in readings:
            t = dt.datetime.fromisoformat(o["night"]).replace(hour=o.get("hour", 7), tzinfo=dt.timezone.utc) + dt.timedelta(days=1)
            w.writerow({"template_version": "1", "instrument_model": "SQM-L", "instrument_id": o["station"], "utc": t.strftime("%Y-%m-%dT%H:%M:%SZ"),
                        "local_time": (t + dt.timedelta(hours=sqm.local_offset_h(t))).strftime("%H:%M"), "location_precision_m": "10", "units": "mag/arcsec2",
                        "pointing": "zenith", "cloud": "clear", "local_light": "none", **{k: v for k, v in o.items() if k in sqm.COLUMNS}})
    return path


# ---------------------------------------------------------------- leaks

def test_no_fit_sees_the_place_or_the_dark_moon_period_it_is_scored_on():
    places, _ = B.gather(campaign(place_noise=0.2, night_noise=0.1), MODEL)
    place = np.repeat(np.arange(len(places)), [len(p["nights"]) for p in places])
    lun = np.array([n[0] for p in places for n in p["nights"]])
    scored = np.zeros(len(place), int)
    for train, test in B.folds(place, lun):
        assert train.any() and not set(place[train]) & set(place[test]) and not set(lun[train]) & set(lun[test])
        scored += test
    assert (scored == 1).all()


@pytest.mark.parametrize("ruined", [lambda o: o["station"] == "Site 3", lambda o: B.lunation(o["night"]) == 320], ids=["place", "dark-moon period"])
def test_spoiling_a_place_or_a_dark_moon_period_does_not_move_its_own_predictions(ruined):
    # The same check from outside: whatever is read there, the prediction made for it must stay put.
    def predictions(readings):
        places, _ = B.gather(readings, MODEL)
        out = {}
        for p, q in zip(places, B.evaluate(places, MODEL.natural)["by_place"]):
            dates = sorted(o["night"] for o in readings if o["station"] == p["name"])
            out |= {(p["name"], d): miss + n[1] for d, n, miss in zip(dates, p["nights"], q["candidate"]["nights"])}
        return out
    rows = campaign(place_noise=0.2, night_noise=0.1)
    a, b = predictions(rows), predictions([o | {"reading": o["reading"] - 2} if ruined(o) else o for o in rows])
    own = {(o["station"], o["night"]) for o in rows if ruined(o)}
    assert own and all(abs(a[k] - b[k]) < 0.011 for k in own)
    assert any(abs(a[k] - b[k]) > 0.05 for k in a.keys() - own)             # it does move the others, so the check can fail


def test_a_dark_run_is_one_period_and_the_next_one_is_the_next_number():
    # The dark windows printed in docs/observing/uf-pilot-protocol.md.
    runs = (("2027-02-02", "2027-02-13"), ("2027-03-03", "2027-03-14"), ("2027-04-01", "2027-04-11"), ("2027-05-02", "2027-05-11"))
    n = [{B.lunation(d) for d in run} for run in runs]
    assert all(len(x) == 1 for x in n) and [min(x) - min(n[0]) for x in n] == [0, 1, 2, 3]


def test_repeats_and_near_neighbors_are_one_place_and_one_value_a_night():
    rows = campaign(night_noise=0.1)
    near = [o | {"station": f"{o['station']} {k}", "lat": o["lat"] + k * 0.015, "reading": o["reading"] + 0.1 * k} for o in rows for k in (0, 1, 2)]     # a chain, 1.7 km apart
    places, _ = B.gather(near + rows + rows, MODEL)
    assert [len(p["nights"]) for p in places] == [9] * len(SPOTS)
    one = next(p for p in places if p["name"] == "Site 0, Site 0 0, Site 0 1, Site 0 2")
    first = [o["reading"] for o in near + rows + rows if o["station"].startswith("Site 0") and o["night"] == min(q["night"] for q in rows if q["station"] == "Site 0")]
    assert one["nights"][0][1] == pytest.approx(np.median(first))


# ---------------------------------------------------------------- verdicts

def test_a_model_that_is_1_4_times_too_dark_is_found_and_corrected():
    r = judge(campaign(scale=1.4, place_noise=0.1, night_noise=0.1))
    assert r["status"] == B.GATE and r["rmse_change_95"][1] < 0
    assert r["scale"]["all_readings"] == pytest.approx(1.4, abs=0.1) and r["overall"]["current"]["bias"] > 0.2 > 0.05 > abs(r["overall"]["candidate"]["bias"])
    assert judge(campaign(scale=1.4))["scale"]["all_readings"] == pytest.approx(1.4, rel=0.005)


def test_better_is_not_good_enough_by_itself():
    assert judge(campaign(seed=2, scale=2.5, place_noise=0.35, night_noise=0.1))["status"] == B.SOME


def test_station_noise_alone_is_not_an_improvement():
    found = [judge(campaign(s, place_noise=0.2, night_noise=0.1))["status"] != B.NONE for s in range(60)]
    assert np.mean(found) <= 0.05


def anywhere(rng, n):
    """`n` random places on the map, half in each county, at least 3 km apart. Much of both is dark, Levy most of all."""
    out = []
    for c in B.COUNTIES:
        cells, want = np.argwhere(MODEL.county == c), len(out) + n // 2
        while len(out) < want:
            r, k = cells[rng.integers(len(cells))]
            p = float(MODEL.grid.lats()[r]), float(MODEL.grid.lons()[k])
            if all(np.hypot((p[0] - q[0]) * 111, (p[1] - q[1]) * 97) > 3 for q in out):
                out.append(p)
    return out


def test_a_real_error_is_often_missed_with_few_places():
    # The rates quoted in docs/observing/calibration-plan.md: light 1.4 times brighter than modeled, places off by 0.2 mag, nights by 0.1.
    found = lambda spots: np.mean([judge(campaign(s, 1.4, 0.2, 0.1, spots=spots(s)))["status"] in (B.SOME, B.GATE) for s in range(60)])
    assert 0.4 < found(lambda s: SPOTS) < 0.7                                                   # twelve places, most of them towns
    assert found(lambda s: anywhere(np.random.default_rng(1000 + s), 10)) < 0.25                # the bare minimum, picked at random


def test_a_logger_with_many_nights_has_one_vote():
    # One place matches the model on 60 nights; eleven others, on 3 nights each, are 0.6 mag brighter than modeled.
    good, bad = campaign(spots=SPOTS[-1:], nights=60), campaign(scale=1.0, spots=SPOTS[:-1], nights=9)
    r = judge([o | {"station": "Logger"} for o in good] + [o | {"reading": o["reading"] - 0.6} for o in bad])
    assert r["overall"]["current"]["rmse"] == pytest.approx(0.6 * (11 / 12) ** 0.5, abs=0.01)


# ---------------------------------------------------------------- too little data

def run(tmp_path, readings):
    f = write(tmp_path / "in.csv", readings)
    code = B.main([f])
    return code, json.loads((tmp_path / "in.calibration.json").read_text(encoding="utf-8")), (tmp_path / "in.calibration.md").read_text(encoding="utf-8")


ONE_RUN = [d for d in DARK if B.lunation(d.isoformat()) == 320]


@pytest.mark.parametrize("readings, reason", [
    (campaign(spots=SPOTS[:10]), "Levy County has 4 places with at least 3 nights; 5 are needed."),
    (campaign(nights=2), "Alachua County has 0 places"),
    (campaign(dark=ONE_RUN), "One of the fits would rest on 0 places; 5 are needed."),
    (campaign(hour=3), "Levy County has 0 places"),                                         # 10 or 11 pm: outside the hours the model describes
    (campaign(spots=SPOTS[:6] + [(29.19, -82.14 + 0.03 * k) for k in range(6)]), "Levy County has 0 places"),      # Ocala
], ids=["four places in Levy", "two nights each", "one dark-moon period", "wrong hours", "another county"])
def test_too_little_data_gives_reasons_and_no_numbers(tmp_path, readings, reason):
    (tmp_path / "in.calibration.svg").write_text("a plot from an earlier run")
    code, r, md = run(tmp_path, readings)
    assert code == 2 and r["status"] == B.SHORT and any(x.startswith(reason) for x in r["reasons"])
    assert set(r) == {"plan", "made", "status", "reasons", "accepted", "refused", "left_out", "sha256"}
    assert not re.search(r"\d\.\d", md + json.dumps(r["reasons"])) and not (tmp_path / "in.calibration.svg").exists()


# ---------------------------------------------------------------- privacy and independence

def test_private_stations_are_not_named_and_no_position_is_given(tmp_path, capsys):
    rows = [o | {"station": "Secret farm", "reuse": "private"} if o["station"] == "Site 1" else o | {"station": "Hidden pond", "location_public": "no"}
            if o["station"] == "Site 7" else o for o in campaign(scale=1.4, night_noise=0.1)]
    code, r, md = run(tmp_path, rows)
    text = md + json.dumps(r) + (tmp_path / "in.calibration.svg").read_text(encoding="utf-8") + capsys.readouterr().out
    assert code == 0 and "Secret" not in text and "Hidden" not in text and "Site 0" in text
    hidden = [p for p in r["by_place"] if p["name"].startswith("Place ")]
    assert [p["name"] for p in hidden] == ["Place A", "Place B"] and all(p["county"] is None for p in hidden)
    assert not any(f"{abs(v):.3f}"[:5] in text for s in SPOTS for v in s)
    # The modeled sky is public, so a modeled value would give the cell away: only the differences are written.
    assert all(v == round(v, 2) for p in hidden for k in ("current", "candidate") for v in (p[k]["bias"], p[k]["mae"], p[k]["rmse"], *p[k]["nights"]))
    assert set(hidden[0]) == {"name", "county", "place_nights", "current", "candidate"} and set(hidden[0]["current"]) == {"bias", "mae", "rmse", "nights"}


opened, watching = [], []                # a hook can't be removed, so it only listens while something is in `watching`
sys.addaudithook(lambda event, args: opened.append((str(args[0]), args[1])) if watching and event == "open" else None)


def test_it_reads_only_the_readings_and_the_shipped_sky_and_writes_only_beside_the_readings(tmp_path):
    f = write(tmp_path / "in.csv", campaign(scale=1.4))
    watching.append(True)
    B.main([f])
    watching.clear()
    data = [(p, m) for p, m in opened if str(ROOT) in p and not p.endswith((".py", ".pyc"))]
    assert {Path(p).name for p, _ in data} == {"engine.json", "baseline_a15.bin", "county_a15.bin"} and all("w" not in (m or "") for _, m in data)
    source = Path(B.__file__).read_text(encoding="utf-8").lower()
    assert not any(w in source for w in ("globe", "seed_mag", '"anchor"', '"sites"', "pipeline.sanity", "import sanity"))


def test_the_ten_reference_values_make_no_difference(tmp_path):
    e = json.loads((B.DATA / "engine.json").read_text(encoding="utf-8"))
    bare = {"grids": {"a15": e["grids"]["a15"]}, "files": {k: e["files"][k] for k in ("baseline_a15", "county_a15")}, "physics": {"L_nat": e["physics"]["L_nat"]}}
    (tmp_path / "engine.json").write_text(json.dumps(bare), encoding="utf-8")
    for f in ("baseline_a15.bin", "county_a15.bin"):
        shutil.copy(B.DATA / f, tmp_path)
    m = B.load_model(tmp_path)
    assert np.array_equal(m.light, MODEL.light) and np.array_equal(m.county, MODEL.county) and m.natural == MODEL.natural


def test_readings_stay_out_of_the_published_folder():
    with pytest.raises(SystemExit, match="out of web/"):
        B.main([ROOT / "web" / "public" / "readings.csv"])


# ---------------------------------------------------------------- why the model reads dark

def test_the_bias_numbers_in_the_readme_match_the_saved_results():
    r = json.loads((ROOT / "analysis" / "calibration" / "results.json").read_text(encoding="utf-8"))
    text = (ROOT / "analysis" / "calibration" / "README.md").read_text(encoding="utf-8")
    for name, c in r["cases"].items():
        undone = f"{1 - c['mean_shift'] / c['mean_shift_before_refit']:.0%}" if c["mean_shift_before_refit"] else "–"
        assert f"| {name} | {c['median_before_refit']:+.2f} | {c['median']:+.2f} | {c['median_by_place']:+.2f} | {c['rmse_references']:.2f} | {undone} |" in text, name
    for name, g in r["cases"]["as shipped"]["groups"].items():
        assert f"| {name} | {g['readings']} | {g['places']} | {g['median']:+.2f} | {g['median_by_place']:+.2f} |" in text, name
    before, after = r["cases"]["as shipped"]["groups"]["before 11 pm"], r["evening_sky"]["groups"]["before 11 pm"]
    assert f"from {before['median_by_place']:+.2f} to {after['median_by_place']:+.2f} with one vote" in text and f"{r['evening_sky']['busiest_place_brighter_by']:.1f} mag\nbrighter" in text
    s, (lo, hi) = r["scale_that_zeroes_the_median"], r["interval_95"]["median"]
    assert f"{s['scale']:.2f} times" in text and f"to {s['rmse_references']:.2f} mag" in text and f"between {lo:+.2f} and {hi:+.2f} mag" in text
