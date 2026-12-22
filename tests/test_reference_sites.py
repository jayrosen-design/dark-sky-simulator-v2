"""Reference sites stay at the positions that were checked (JAY-27, ADR 0017). Moving one shifts the brightness fit, and so
every value on the map, so a changed coordinate should fail here until its source is written down again."""
import json
import math
from pathlib import Path

import pytest
import yaml
from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web" / "public" / "dark-sky" / "data"
SITES = {s["id"]: {**s, "county": c} for c in ("12001", "12075")
         for s in yaml.safe_load((ROOT / "counties" / c / "manifest.yaml").read_text(encoding="utf-8"))["sites"]}
COUNTIES = {f["properties"]["GEOID"]: shape(f["geometry"]) for f in json.loads((DATA / "counties.geojson").read_text(encoding="utf-8"))["features"]}
# Published points read on 2026-12-21, typed in from the source rather than copied from the manifest.
PUBLISHED = {
    "RHO-Dome1": (29.40165, -82.5866),        # Minor Planet Center station 831, through MPECWatch
    "CAV-BillyDodd": (29.40833, -82.86028),   # chieflandastro.com
    "PP-Overlook": (29.5741, -82.3350),       # US 441 boardwalk, floridahikes.com
    "SF-Entrance": (29.7146, -82.4609),       # Millhopper Road trailhead, floridahikes.com
}


def km(a, b):
    return math.hypot((a[0] - b[0]) * 110.9, (a[1] - b[1]) * 111.32 * math.cos(math.radians(a[0])))


@pytest.mark.parametrize("sid", PUBLISHED)
def test_checked_sites_are_at_the_published_point(sid):
    s = SITES[sid]
    assert km((s["lat"], s["lon"]), PUBLISHED[sid]) < 0.1   # a quarter of a map cell


@pytest.mark.parametrize("sid", SITES)
def test_every_site_is_inside_its_county_and_says_where_its_position_came_from(sid):
    s = SITES[sid]
    assert COUNTIES[s["county"]].contains(Point(s["lon"], s["lat"]))
    assert len(s["position"]) > 15


def test_the_data_package_was_built_with_these_positions():
    built = {s["id"]: s for s in json.loads((DATA / "engine.json").read_text(encoding="utf-8"))["sites"]}
    assert built.keys() == SITES.keys()
    for sid, s in SITES.items():
        assert (built[sid]["lat"], built[sid]["lon"], built[sid]["name"], built[sid]["position"]) == (s["lat"], s["lon"], s["name"], s["position"])


def test_the_two_unconfirmed_points_say_so():
    assert {sid for sid, s in SITES.items() if s["position"].startswith("UNCONFIRMED")} == {"NB-Rural", "US19-South"}
