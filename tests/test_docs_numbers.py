"""The accuracy figures quoted in the README must match the current data package (JAY-30: nothing stale after a rebuild)."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
E = json.loads((ROOT / "web" / "public" / "dark-sky" / "data" / "engine.json").read_text(encoding="utf-8"))
SECTION = re.search(r"## How accurate is it\?\n(.*?)\n## ", (ROOT / "README.md").read_text(encoding="utf-8"), re.S).group(1)


def test_readme_accuracy_table_matches_the_data_package():
    g, m = E["sanity"]["globe_at_night"], E["growth_model"]
    assert g["median_residual_sqm"] > 0 and g["median_residual_by_place"] > 0  # the table says "darker"
    for text in (
        f"Fit to {E['anchor']['n_sites']} reference sites | {E['anchor']['rmse_mag']:.2f} mag",
        f"{g['n_sqm']} public sky-meter readings, never used in the fit ({g['sqm_first'][:4]}–{g['sqm_last'][:4]}) | model a median {g['median_residual_sqm']:.2f} mag darker",
        f"about {10 ** (0.4 * g['median_residual_sqm']):.1f} times brighter",
        f"each of their {g['sqm_places']} places | model a median {g['median_residual_by_place']:.2f} mag darker",
        f"{g['sqm_most_at_one_place']} of the {g['n_sqm']} come from one place",
        f"{m['median_ape_pct']:.1f}% typical error, against {m['nochange_median_ape_pct']:.1f}% for \"no change\"",
        f"(correlation {m['rate_corr']:.2f})",
    ):
        assert text in SECTION, text


def test_site_evidence_is_recorded_for_every_site():
    """None means no public meter reading within 5 km; a missing key would show as "unknown" in the app."""
    for s in E["sites"]:
        near = s["sqm_near"]
        if near is not None:
            assert 0 < near["places"] <= near["n"] <= E["sanity"]["globe_at_night"]["n_sqm"]
            assert near["first"] <= near["last"]
