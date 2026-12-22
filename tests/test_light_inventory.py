"""JAY-28: owners' street-light lists are counted once, by place and source, with unknowns left unknown. All rows here are made up."""
import csv
from pathlib import Path

import pytest
import yaml

from ingest import light_inventory as li

ROOT = Path(__file__).resolve().parents[1]
ROW = {c: "" for c in li.COLUMNS} | {"row_id": "A1", "owner": "Coop", "jurisdiction": "Unincorporated Levy County", "count": "40", "location_type": "area", "usd_per_light_month": "$12.50"}
POINT = ROW | {"row_id": "P1", "count": "1", "location_type": "surveyed", "lat": "29.475", "lon": "-82.86", "jurisdiction": "Chiefland", "owner": "City"}


def write(path, rows):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, li.COLUMNS)
        w.writeheader()
        w.writerows(rows)
    return path


def test_totals_agree_by_place_owner_and_location(tmp_path):
    rows, notes = li.read([write(tmp_path / "coop.csv", [ROW, ROW | {"row_id": "A2", "jurisdiction": "Town of Bronson", "count": "1,200", "usd_per_light_month": "unknown"}]),
                           write(tmp_path / "city.csv", [POINT, ROW | {"row_id": "A1", "owner": "unknown", "jurisdiction": "", "count": "3", "location_type": ""}])])
    r = li.reconcile(rows)
    assert not notes
    assert r["total"] == 1244 == sum(r["received"].values()) == sum(r["by"]["owner"].values()) == sum(r["by"]["place"].values()) == sum(r["by"]["location"].values())
    assert r["received"] == {"Outside Chiefland": 1240, "Chiefland": 1, "Unknown": 3}       # no place given is not guessed
    assert r["by"]["owner"]["unknown"] == 3
    assert r["by"]["location"] == {"area": 1240, "surveyed": 1, "unknown": 3}               # observed points stay apart from areas


def test_a_light_listed_twice_counts_once(tmp_path):
    near, far = POINT | {"row_id": "D7", "owner": "Coop", "lat": "29.47505"}, POINT | {"row_id": "D8", "lat": "29.4752"}      # 6 m and 22 m away
    rows, notes = li.read([write(tmp_path / "a.csv", [ROW, ROW, POINT]), write(tmp_path / "b.csv", [near, far])])
    assert sum(r["n"] for r in rows) == 42
    assert ["counted once" in n for _, n in notes] == [True, True]


def test_a_missing_rate_is_counted_not_filled_in(tmp_path):
    rows, _ = li.read([write(tmp_path / "a.csv", [ROW, ROW | {"row_id": "A2", "count": "10", "usd_per_light_month": ""}, ROW | {"row_id": "A3", "count": "5", "usd_per_light_month": "unknown"}])])
    r = li.reconcile(rows)
    assert (r["no_rate"], r["monthly_bill_known"]) == (15, 500.0)


def test_bad_rows_are_reported(tmp_path):
    rows, notes = li.read([write(tmp_path / "a.csv", [ROW | {"count": "some"}, ROW | {"row_id": "A2", "location_type": "surveyed"}, ROW | {"row_id": "A3", "location_type": "roughly"}])])
    assert [r["location"] for r in rows] == ["area", "unknown"] and len(notes) == 3


def test_template_reads_and_nothing_private_goes_in_the_site():
    rows, notes = li.read([ROOT / "web" / "public" / "dark-sky" / "levy-lighting-data-request.csv"])
    assert len(rows) == 2 and not notes
    with pytest.raises(SystemExit, match="out of web/"):
        li.main([ROOT / "web" / "public" / "dark-sky" / "levy-lighting-data-request.csv"])


def test_modeled_counts_match_the_levy_page():
    stocks = {s["id"]: s for s in yaml.safe_load((ROOT / "counties" / "12075" / "manifest.yaml").read_text(encoding="utf-8"))["stocks"]}
    page = (ROOT / "web" / "src" / "components" / "LevyPanel.tsx").read_text(encoding="utf-8")
    m, u = stocks["municipal"]["n"], stocks["utility"]["n"]
    assert f"The {m + u:,} street lights in Levy County ({m} in Chiefland, {u:,} elsewhere)" in page
    assert sum(stocks["utility"]["tariff"].values()) == pytest.approx(1)
