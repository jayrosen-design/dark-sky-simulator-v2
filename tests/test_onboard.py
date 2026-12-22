"""JAY-190: a new county starts from public data, stays out of the app, and says what is measured, modeled and missing.

No test here uses the network: a made-up county answers in place of TIGERweb and Overpass, through the real connectors.
"""
import json
import re
from pathlib import Path

import numpy as np
import pytest
import requests
import yaml

from engine import bortle
from ingest import common, light_inventory
from ingest.common import RAW
from pipeline import build, onboard, viirs_mode
from pipeline.config import COUNTIES, load_county, load_region, load_seed

FIPS = "12999"
VALIDATION = ("12069", "12093")
E = json.loads((onboard.DATA / "engine.json").read_text(encoding="utf-8"))
RATES = E["public_rates"]


def box(w, s, e, n):
    return {"type": "Polygon", "coordinates": [[[w, s], [e, s], [e, n], [w, n], [w, s]]]}


def bg(geoid, lon, lat, homes, urban):
    return {"GEOID": geoid, "INTPTLAT": str(lat), "INTPTLON": str(lon), "AREALAND": 2e7, "HU100": homes, "POP100": 2 * homes, "UR": "U" if urban else "R"}


COUNTY = [({"GEOID": FIPS, "STATE": "12", "BASENAME": "Test", "NAME": "Test County", "HU100": 2500}, box(-81.94, 28.56, -81.16, 28.94))]   # wide enough for two road tiles
TIGER = {   # layer -> [(properties, geometry)]
    "82": COUNTY, "2": [({"NAME": "I- 1"}, {"type": "LineString", "coordinates": [[-81.9, 28.7], [-81.4, 28.7]]})],
    "8": [(bg("a", -81.80, 28.75, 2000, True), None), (bg("b", -81.50, 28.65, 500, False), None), (bg("c", -81.60, 28.20, 9000, True), None)],
    "26": [({"GEOID": "1", "STATE": "12", "BASENAME": "Midtown", "NAME": "Midtown city", "INTPTLAT": "28.75", "INTPTLON": "-81.80", "POP100": 4000}, box(-81.84, 28.71, -81.76, 28.79))],
}


class Net:
    """Stands in for requests.request. `fail` maps the nth Overpass request to a status code or a body."""
    def __init__(self):
        self.sent, self.fail = [], {}

    def __call__(self, method, url, data=None, headers=None, **_):
        self.sent.append((url, headers))
        r = requests.Response()
        r.status_code, r.url = 200, url
        if "overpass" in url:
            answer = self.fail.get(sum("overpass" in u for u, _ in self.sent))
            q, roads = data["data"], [[[-81.9, 28.75], [-81.3, 28.75]], [[-81.82, 28.72], [-81.78, 28.78]], [[-81.5, 28.6], [-81.5, 28.7]]]
            els = ([{"id": i, "tags": {"highway": "residential"} | ({"lit": "yes"} if i == 1 else {}), "geometry": [{"lon": x, "lat": y} for x, y in g]} for i, g in enumerate(roads)]
                   if "highway" in q else [{"id": 9, "lon": -81.80, "lat": 28.75, "tags": {"leisure": "pitch", "sport": "baseball", "lit": "yes"}}])
            body = {"elements": els}
            if isinstance(answer, int):
                r.status_code = answer
            elif answer:
                body["remark"] = answer
        else:
            layer = re.search(r"/(\d+)/query", url)[1]
            body = {"features": [{"type": "Feature", "properties": dict(q), "geometry": g} for q, g in TIGER.get(layer, [])]}
        r._content = json.dumps(body).encode()
        return r

    def hosts(self):
        return [u.split("/")[2] for u, _ in self.sent]


@pytest.fixture
def net(tmp_path, monkeypatch):
    n = Net()
    monkeypatch.setattr(requests, "request", n)
    monkeypatch.setattr(common, "RAW", tmp_path / "raw")
    monkeypatch.setattr(onboard, "ONBOARDING", tmp_path / "onboarding")
    monkeypatch.setattr(onboard, "PAUSE", {"overpass-api.de": 0, "tigerweb.geo.census.gov": 0})
    # The shared folder already holds another area's block groups under the one name the connector uses for every area.
    (tmp_path / "raw").mkdir()
    (tmp_path / "raw" / "census_block_groups.json").write_text(json.dumps({"rows": []}))
    n.manifest, n.page = tmp_path / "onboarding" / FIPS / "manifest.yaml", tmp_path / "raw" / "onboarding" / FIPS / "report.html"
    n.read = lambda: yaml.safe_load(n.manifest.read_text(encoding="utf-8"))
    n.lights = lambda: {r["stock"]: r for r in n.read()["derived"]}
    return n


def contract(m):
    """What tests/test_data_contracts.py asks of the counties in the app."""
    assert m["stocks"] and m["fips"] and m["name"]
    for s in m["stocks"]:
        assert 0 < s["confidence"] <= 1 and sum(s["spd_mix"].values()) == pytest.approx(1)
        for spd, um in s["u_mix"].items():
            assert sum(um.values()) == pytest.approx(1), (s["id"], spd)
    assert [r["stock"] for r in m["derived"]] == [s["id"] for s in m["stocks"]]
    assert all(r["from"] and r["basis"] in ("listed", "modeled") and 0 < r["confidence"] <= 1 for r in m["derived"])


def test_a_county_with_no_layer_gets_the_fallback_and_says_so(net, capsys):
    onboard.main([FIPS])
    m, d, out, page = net.read(), net.lights(), capsys.readouterr().out, net.page.read_text(encoding="utf-8")
    contract(m)
    # All 2,500 homes of the county and none of its neighbor's 9,000, at the shipped rates
    assert d["municipal"]["lights"] + d["utility"]["lights"] == pytest.approx(RATES["urban_per_hu"] * 2000 + RATES["rural_per_hu"] * 500, abs=1.5)
    assert d["private_residential"]["lights"] == pytest.approx(2500 * 1.379, abs=1)
    assert {d[k]["confidence"] for k in ("municipal", "utility")} == {0.2}
    for text in (out, page, net.manifest.read_text(encoding="utf-8")):
        assert "has not been tested in this county" in text and "uncalibrated planning projection" in text
    assert f"-m pipeline.onboard {FIPS} --viirs --ee-project" in out and f"-m pipeline.onboard {FIPS} --viirs --ee-project" in page
    assert "Census homes place the private light" in out and "VIIRS not loaded" in m["inputs"]["private_light_placed_by"]
    assert "Satellite radiance (VIIRS)" in page.split("<h2>Missing</h2>")[1] and "A streetlight layer" in page.split("<h2>Missing</h2>")[1]
    town, dark = m["preview_sky"][0], m["preview_sky"][-1]
    assert town["name"] == "Midtown" and town["mag"] < dark["mag"] <= 22


def test_requests_are_anonymous_and_a_second_run_needs_none(net):
    onboard.main([FIPS])
    assert set(net.hosts()) == {"tigerweb.geo.census.gov", "overpass-api.de"}
    assert not [h for _, h in net.sent if re.search(r"jay|rosen|dark.?sky", json.dumps(h), re.I)]
    first = len(net.sent)
    before = net.read()
    onboard.main([FIPS])
    assert len(net.sent) == first and net.read() == before


@pytest.mark.parametrize("failure", [429, 504, "runtime error: Query timed out"])
def test_a_refusal_stops_at_once_and_the_next_run_continues(net, failure):
    net.fail = {2: failure}
    with pytest.raises(SystemExit, match="overpass-api.de"):
        onboard.main([FIPS])
    assert net.hosts().count("overpass-api.de") == 2 and not [h for h in net.hosts() if "kumi" in h]   # no retry, no mirror
    assert not net.manifest.exists()
    net.fail = {}
    onboard.main([FIPS])
    assert net.hosts().count("overpass-api.de") == 4   # two road tiles, one of them asked again, and the sports venues


def points(path, n, lon, lat):
    fc = {"features": [{"geometry": {"type": "Point", "coordinates": [lon + 0.0002 * (i % 40), lat + 0.0002 * (i // 40)]}} for i in range(n)]}
    path.write_text(json.dumps(fc))
    return str(path)


def test_a_point_layer_replaces_the_estimate_only_where_it_looks_complete(net, tmp_path):
    onboard.main([FIPS])
    guess = net.lights()
    net.manifest.unlink()
    onboard.main([FIPS, "--lights", points(tmp_path / "city.geojson", 900, -81.804, 28.746)])
    d = net.lights()
    contract(net.read())
    assert (d["listed_points"]["lights"], d["listed_points"]["basis"], d["listed_points"]["confidence"]) == (900, "listed", 0.9)
    assert "municipal" not in d and d["utility"] == guess["utility"]     # the town has a list; outside it the estimate stays
    onboard.main([FIPS])                                                 # the points are kept, so --lights is needed once
    assert net.lights() == d
    net.manifest.unlink()
    onboard.main([FIPS, "--lights", points(tmp_path / "part.geojson", 40, -81.804, 28.746)])
    assert net.lights() == guess and "looks partial" in net.page.read_text(encoding="utf-8")


def test_a_csv_list_counts_by_town(net, tmp_path):
    import csv
    row = {c: "" for c in light_inventory.COLUMNS} | {"owner": "Coop", "location_type": "area"}
    with open(tmp_path / "owner.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, light_inventory.COLUMNS)
        w.writeheader()
        w.writerows([row | {"row_id": "1", "jurisdiction": "City of Midtown", "count": "800"}, row | {"row_id": "2", "jurisdiction": "Unincorporated Test County", "count": "300"},
                     row | {"row_id": "3", "jurisdiction": "Elsewhere", "count": "70"}])
    onboard.main([FIPS, "--lights", str(tmp_path / "owner.csv")])
    d = net.lights()
    contract(net.read())
    assert (d["listed_in_towns"]["lights"], d["listed_outside_towns"]["lights"]) == (800, 300) and not {"municipal", "utility"} & d.keys()
    assert "70 lights listed for &#x27;Elsewhere&#x27;" in net.page.read_text(encoding="utf-8")
    assert light_inventory.place_of("Unincorporated Levy County") == "Unincorporated"   # the importer is put back


@pytest.mark.parametrize("words,area", [("City of Okeechobee", "Okeechobee"), ("Okeechobee County", onboard.OUTSIDE), ("Unincorporated Okeechobee", onboard.OUTSIDE),
                                        ("City of Okeechobee, Okeechobee County", "Okeechobee"), ("Fort Pierce", None), ("", None)])
def test_a_county_and_its_town_can_share_a_name(words, area):
    assert onboard.area_of(words, ["Okeechobee"], "Okeechobee") == area


def test_hand_edits_survive_a_rerun(net):
    onboard.main([FIPS])
    text = net.manifest.read_text(encoding="utf-8")
    net.manifest.write_text(text.replace("sites: []", "sites:   # checked by hand\n  - {id: P, name: The Prairie, lat: 28.60, lon: -81.45}").replace("- id: utility", "- id: utility   # ask the co-op"), encoding="utf-8")
    onboard.main([FIPS])
    after = net.manifest.read_text(encoding="utf-8")
    assert "# checked by hand" in after and "# ask the co-op" in after and after.count(onboard.MARK) == 1
    assert net.read()["preview_sky"][0]["name"] == "The Prairie" and "The Prairie" in net.page.read_text(encoding="utf-8")
    with pytest.raises(SystemExit, match="may hold edits"):
        onboard.main([FIPS, "--lights", "any.geojson"])


def test_satellite_mode_reads_this_countys_radiance_only(net, monkeypatch):
    onboard.main([FIPS])
    seen = []
    def cached(grid, years=None):
        seen.append(common.RAW)
        return True
    monkeypatch.setattr(viirs_mode.viirs_gee, "available", cached)
    monkeypatch.setattr(viirs_mode.viirs_gee, "annual_medians", lambda g, years, **_: {y: (np.fromfunction(lambda r, c: 1 + c, (g.ny, g.nx)), None) for y in years})
    onboard.main([FIPS])
    assert set(seen) == {net.page.parent} and net.read()["inputs"]["private_light_placed_by"].startswith("VIIRS")
    assert "To add the satellite data" not in net.page.read_text(encoding="utf-8")


@pytest.mark.parametrize("fips,why", [("99999", "not a Florida county"), ("12083", "already in the app")])
def test_codes_that_make_no_new_county_are_refused(net, monkeypatch, fips, why):
    if fips == "12083":
        monkeypatch.setitem(TIGER, "82", COUNTY + [({"GEOID": "12083", "BASENAME": "Marion"}, COUNTY[0][1])])
    with pytest.raises(SystemExit, match=why):
        onboard.main([fips])


# ---------------------------------------------------------------- the real repository

@pytest.mark.parametrize("fips", VALIDATION)
def test_the_validation_counties_are_complete_and_stay_out_of_the_app(fips):
    if not (onboard.ONBOARDING / fips).exists():
        pytest.skip(f"{fips} is not built yet: python -m pipeline.onboard {fips}")
    text = (onboard.ONBOARDING / fips / "manifest.yaml").read_text(encoding="utf-8")
    m = yaml.safe_load(text)
    contract(m)
    assert m["fips"] == fips and onboard.UNTESTED in text
    homes = m["inputs"]["homes"]
    assert homes["on_the_map_grid"] == pytest.approx(homes["census_2020"], rel=0.03)   # a missing page of block groups would show here
    assert not (COUNTIES / fips).exists() and fips not in load_region()["model_counties"]


def test_only_the_shipped_counties_are_in_counties():
    assert {d.name for d in COUNTIES.iterdir()} == {*load_region()["model_counties"], "region"}


def test_the_template_is_still_a_county_with_no_inventory():
    stocks = {s["id"]: s for s in load_county(onboard.TEMPLATE)["stocks"]}
    assert {(stocks[k]["n"], stocks[k]["confidence"]) for k in ("municipal", "utility")} == {("derived_public", 0.2)}


def test_the_preview_uses_the_apps_colors():
    ts = (onboard.ROOT / "web" / "src" / "engine" / "colors.ts").read_text(encoding="utf-8").split("SKY_STOPS")[1].split("];")[0]
    assert [(float(m), (int(r), int(g), int(b))) for m, r, g, b in re.findall(r"\[([\d.]+), \[(\d+), (\d+), (\d+)\]\]", ts)] == onboard.SKY_STOPS


@pytest.mark.skipif(not (RAW / "census_block_groups.json").exists(), reason="run python -m pipeline.ingest_all first")
def test_the_same_steps_reproduce_the_shipped_sky(monkeypatch):
    """Given the eight counties' own manifests, the light step must return the map the app ships."""
    monkeypatch.setattr(requests, "request", lambda *a, **k: pytest.fail("this test must not use the network"))
    region, seed = load_region(), load_seed()
    a15, _, rg, _ = build.make_grids(region)
    satellite = viirs_mode.available(a15, rg)
    if (E["mode"] == "viirs") != satellite:
        pytest.skip("the shipped package was built in the other mode")
    *_, near, far = onboard.model(E, seed, region, satellite, lambda *_: {f: load_county(f) for f in region["model_counties"]})
    d = bortle.total_mag(near + far, 22.0) - bortle.total_mag(onboard.shipped()[1](), 22.0)
    assert np.abs(d).max() < 0.002
