"""Street-light lists from Levy lighting owners: check, count once, and set beside the modeled counts (JAY-28).

    python -m ingest.light_inventory data_private/lights/*.csv

The template is web/public/dark-sky/levy-lighting-data-request.csv (the Levy page offers it for download). Files stay in
data_private/, which git ignores. This only reports: it never changes counties/12075/manifest.yaml, because replacing an
estimate with an owner's count is a decision for a person.
"""
from __future__ import annotations

import csv
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
COLUMNS = ["row_id", "owner", "jurisdiction", "count", "lamp_type", "watts", "kelvin", "shielding", "billing_class", "usd_per_light_month", "metered",
           "controls", "location_type", "lat", "lon", "place", "last_changed", "as_of", "source", "may_publish", "notes"]
LOCATION = {"surveyed", "approximate", "area", "unknown"}      # surveyed = someone recorded this light; the others are not points on a map
SAME_SPOT_M = 10
TOWNS = ("chiefland", "bronson", "williston", "cedar key", "inglis", "yankeetown", "otter creek", "fanning springs")


def _known(v):
    return v and v.strip().lower() not in ("unknown", "n/a", "na", "?")


def _num(v):
    try:
        x = float(v.replace("$", "").replace(",", ""))
    except ValueError:
        return None
    return x if math.isfinite(x) else None


def place_of(jurisdiction: str) -> str:
    """'Chiefland' is modeled on its own; the model counts everything else, the other towns included, as outside it."""
    j = jurisdiction.lower()
    town = next((t for t in TOWNS if t in j), None)
    return town.title() if town else "Unincorporated" if "unincorporated" in j or "levy" in j else "Unknown"


def read(paths):
    """(lights, problems). A light listed twice counts once: same owner and row id, or surveyed points within 10 m."""
    rows, problems, ids, spots = [], [], {}, []
    for p in paths:
        with open(p, encoding="utf-8-sig", newline="") as f:
            rd = csv.DictReader(f)
            missing = [c for c in COLUMNS if c not in (rd.fieldnames or [])]
            if missing:
                raise SystemExit(f"{Path(p).name}: missing columns: {', '.join(missing)}")
            for r in rd:
                r = {k: (r[k] or "").strip() for k in COLUMNS}
                where = f"{Path(p).name} line {rd.line_num}"
                n = _num(r["count"])
                if n is None or n < 1 or n != int(n):
                    problems.append((where, "count is missing or not a whole number; row left out"))
                    continue
                loc = r["location_type"].lower() or "unknown"
                lat, lon = _num(r["lat"]), _num(r["lon"])
                if loc not in LOCATION:
                    problems.append((where, f"location_type '{loc}' read as unknown"))
                    loc = "unknown"
                if loc == "surveyed" and (lat is None or lon is None or n != 1):
                    problems.append((where, "a surveyed row needs one light and its position; read as area"))
                    loc = "area"
                owner = r["owner"] if _known(r["owner"]) else "unknown"
                key = (owner.lower(), r["row_id"].lower())
                if r["row_id"] and key in ids:
                    problems.append((where, f"same owner and row id as {ids[key]}; counted once"))
                    continue
                if loc == "surveyed":
                    twin = next((s for s in spots if math.hypot((s[0] - lat) * 111320, (s[1] - lon) * 111320 * math.cos(math.radians(lat))) <= SAME_SPOT_M), None)
                    if twin:
                        problems.append((where, f"within {SAME_SPOT_M} m of {twin[3]} ({twin[2]}); counted once, check the owner"))
                        continue
                    spots.append((lat, lon, owner, where))
                ids[key] = where
                rows.append({"n": int(n), "owner": owner, "place": place_of(r["jurisdiction"]), "location": loc,
                             "rate": _num(r["usd_per_light_month"]) if _known(r["usd_per_light_month"]) else None})
    return rows, problems


def reconcile(rows, manifest=ROOT / "counties" / "12075" / "manifest.yaml"):
    stocks = {s["id"]: s["n"] for s in yaml.safe_load(Path(manifest).read_text(encoding="utf-8"))["stocks"]}
    got = Counter()
    for r in rows:
        got["Chiefland" if r["place"] == "Chiefland" else "Unknown" if r["place"] == "Unknown" else "Outside Chiefland"] += r["n"]
    by = defaultdict(Counter)
    for r in rows:
        by["place"][r["place"]] += r["n"]
        by["owner"][r["owner"]] += r["n"]
        by["location"][r["location"]] += r["n"]
    return {"total": sum(r["n"] for r in rows), "modeled": {"Chiefland": stocks["municipal"], "Outside Chiefland": stocks["utility"]}, "received": dict(got),
            "by": {k: dict(v) for k, v in by.items()}, "no_rate": sum(r["n"] for r in rows if r["rate"] is None),
            "monthly_bill_known": round(sum(r["n"] * r["rate"] for r in rows if r["rate"] is not None), 2)}


def main(paths):
    files = [Path(p).resolve() for p in paths]
    if not files:
        raise SystemExit(__doc__)
    if any((ROOT / "web") in p.parents for p in files):
        raise SystemExit("Keep owners' files out of web/: everything there is published. Use data_private/lights/.")
    rows, problems = read(files)
    r = reconcile(rows)
    print(f"{r['total']:,} lights in {len(rows)} rows, {len(problems)} notes")
    for where, why in problems:
        print(f"  {where}: {why}")
    for name, n in r["modeled"].items():
        print(f"{name}: {r['received'].get(name, 0):,} listed, {n:,} modeled (an estimate, not a count)")
    if r["received"].get("Unknown"):
        print(f"No place given: {r['received']['Unknown']:,}")
    for k in ("owner", "place", "location"):
        print(f"By {k}: " + ", ".join(f"{a} {b:,}" for a, b in sorted(r["by"].get(k, {}).items(), key=lambda x: -x[1])))
    print(f"No rate given: {r['no_rate']:,} lights, so their savings stay at $0. Known bills add up to ${r['monthly_bill_known']:,.2f} a month.")
    print("Lights not listed here may still exist: a missing owner's list is not a count of zero.")


if __name__ == "__main__":
    main(sys.argv[1:])
