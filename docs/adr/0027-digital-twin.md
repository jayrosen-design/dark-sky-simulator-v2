# ADR 0027: Toward a digital twin, starting with one monthly satellite file and no server

Status: proposed, nothing built · 2026-12-22 (JAY-191)

## Context
The goal is "a living model of every light and the night sky it leaves" in the region. By **twin** I mean three things: each real light has a
record, the record changes when the light does, and measurements check the result. This project has none of the three yet. Nearly all light
counts are estimates, light is placed by 2024 satellite data, and there are no sky-meter stations. Until then it is a planning model.

| Stream | State | What it could update |
| --- | --- | --- |
| Monthly satellite light | `fetch_monthly.py`, never run. **Its satellite, Suomi NPP, stopped on November 2, 2026** ([notes](../../analysis/growth_benchmark/README.md)) | Where light is |
| Utility and city light lists | 267 surveyed lights. `ingest/light_inventory.py` checks a returned list but doesn't change the model | Counts, lamp types, dates |
| Sky meters | None. The [method](../observing/README.md) and [test](0021-calibration-benchmark.md) are ready | Whether the sky is right |
| Lights found in street photos | No detector yet (JAY-183) | Private lights |

**The replacement satellite is probably NOAA-20.** Its product, [VJ146A2](https://developers.google.com/earth-engine/datasets/catalog/NASA_VIIRS_002_VJ146A2), is in Earth
Engine from January 2018 to about three days ago, with the same band names. It is a different instrument, so it needs checking against Suomi
NPP over 2018–2025 first. I haven't confirmed whether NOAA-21's product is ready.

## Decision
**Build the twin as dated files, one stream at a time, starting with NOAA-20. Add a server only when a stream needs one.**

1. **Check the overlap,** cell by cell, with the pass mark written down before looking.
2. **First version:** once a month a person runs one command. It takes the last twelve months of NOAA-20 light and rebuilds the light map. Tests
   run, a pull request shows what moved, and merging it updates the site. Single months are too noisy: in simulation the monthly test finds
   23% of 30% drops ([ADR 0018](0018-monthly-change-experiment.md)).
3. **Show the date** of the light map in the app, and mark it when it is over three months old.
4. **Then real lists:** let a returned inventory replace an estimated count (JAY-182).

**The limit of step 2:** totals come from light counts, so satellite data only moves private light around inside a county. A real rise would show
in the light map, not in the sky. Changing totals needs its own rule and test, because the sensor misses the blue light of white LEDs.

**A server becomes necessary when** sensors send readings by themselves, a utility list can't be public, people save and share scenarios
(JAY-189), or updates come faster than a person can review them.

**What stays uncalibrated:** every sky brightness, until field readings pass the test in ADR 0021. Newer satellite data doesn't fix the sky, and
public readings suggest real skies are about 1.3 times brighter than modeled. The app must not call itself "live".

## Costs
- **First version:** probably none beyond a person's time. It uses the free noncommercial Earth Engine tier; I didn't recheck its terms.
- **Sensors:** about $5,942 for 2 reference meters, 48 low-cost nodes and 3 gateways (design document 6.7; the listed parts add to $5,262).
- **A server:** no figure, because I have nothing to cite.

## Alternatives not taken
- **Server first,** as in the v3.0 design: it would have nothing live to hold.
- **Sensors first:** they make the sky credible, but need money, sites and a season. They can run alongside.
- **An automatic monthly job:** a rebuild needs about 200 MB of cached inputs and an Earth Engine key, and neither is in the repository. Automate it
  once the manual run is routine.

## Consequences
- If the overlap check fails, the light map stays at 2024 or 2025 and the first stream has to be an inventory.
- The 2012–2024 trend and the 2034 forecast stay on Suomi NPP alone until then.
- "Every light" stays a goal. No stream here counts all private lights.
