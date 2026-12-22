# ADR 0026: A new county starts as a draft, outside the app

Status: proposed, not reviewed · 2026-12-22 (JAY-190)

## Context
Adding a county meant copying a manifest by hand and rebuilding the app's whole region. The ticket asks for a command that builds a
county's data package from public data in ten working days or less, tried on Lake (12069) and Okeechobee (12093).

## Decision
- **One command, `python -m pipeline.onboard <fips>`.** It runs the shipped placement and light steps from `pipeline/build.py` on one county, with the
  shipped kernels, streetlight rates and brightness scale. Given the eight counties' own manifests, the same steps return the shipped map
  within 0.002 mag (a test checks this).
- **Drafts live in `onboarding/`, not `counties/`.** The build only reads the counties listed in `counties/region`, but the accuracy baseline
  fingerprints every file in `counties/`. Joining the app is a separate decision. The shared grid would have to grow, the satellite data
  would have to be fetched again, and the change would move the shipped numbers.
- **Each county has its own cache folder.** Some connectors name their cache files without the area, and satellite files are named by grid size. In
  the shared folder, a new county would silently get north-central Florida's data.
- **Light from outside the county follows the build's rule:** Alachua's lights per home for every home within about 100 km. Ballfields there
  go off at 22:30, as in the build ([ADR 0029](0029-outside-ballfields-coast-resampling.md)), so they add nothing late at night.
- **Stocks come from Marion's manifest,** one of the six counties with no inventory. All six have the same stocks.
- **One try per request.** The connectors retry five times and then switch to a mirror. This command stops at the first failure, keeps what arrived, and
  waits a minute between Overpass requests. It also refuses Overpass answers that arrive incomplete, which the connectors would cache.
- **Requests carry a neutral name.** The connectors' own user agent holds the owner's web address.
- **A light list replaces the estimate town by town,** and only where it has at least half as many lights as the estimate. A shorter list is probably
  one owner's share. Half is a judgment.
- **No satellite data means housing mode, said out loud.** The command never tries to sign in unless `--viirs` is given.

## How good the fallback is
Tested on Levy, with the shipped map as the reference:

- The shared rates return Levy's 3,135 lights exactly, **but only because they were solved from it**. Levy has no all-urban block groups, so the "rural"
  rate is simply Levy's total divided by its homes. That total is a desk estimate, so every rural count in a new county rests on it.
- With Levy left out, Alachua's rate gives 7,343 lights, 2.3 times too many.
- The sky moves less: 0.02 mag brighter for the middle cell with the shared rates, and 0.04 with Levy left out. Rosemary Hill reads 0.06 and 0.24 mag brighter.
  Bronson is the worst place, 0.54 mag darker with the shared rates, because homes put its light somewhere else than the satellite does.
- Satellite placement helps: the middle 90% of cells is then within 0.03 mag of the shipped map, instead of 0.12.
  Not everywhere, though: Chiefland is then 0.23 mag darker, instead of 0.01.
- The brightness scale was fitted with satellite placement. Fitted with housing placement it would be 6% higher, which is at most
  0.06 mag, so I use the shipped scale for both.

This compares the model with itself. It says nothing about how close either is to the real sky.

## Results
Both counties use the fallback rates and housing placement, with no streetlight layer and no satellite data. Built on 2026-12-22.

| | Okeechobee (12093) | Lake (12069) |
| --- | --- | --- |
| Status | built | **not built yet:** OpenStreetMap's server kept answering 502 |
| Homes, Census 2020 | 18,484 | 177,628 |
| Streetlights, estimated | 4,711 (confidence 0.2) | – |
| Sky at the county's main town, modeled | Okeechobee 19.99 | – |
| Darkest cell, modeled | 21.91, with 91% of the artificial light from outside the county | – |

No number here has been checked against a count or a sky reading in either county. Kissimmee Prairie has no value of its own, because I found no
published position I could read. It needs a line under `sites`.

## Not decided here
- **Mixed block groups.** The build counts a home as urban only if its whole block group is. In Lake, mixed block groups hold 53% of the homes and get the low
  rate. The shipped rates were solved with the same rule, so this command follows it. Changing it would change six counties in the app.
- **Points in the app.** The build knows one list of surveyed points, Gainesville's. A county with its own points needs a small change there before it can join.

## Alternatives not taken
- **A flag on `pipeline.build`:** that command writes the shipped package, so a slip would change the app.
- **One statewide rate per home:** there is no second real inventory to fit it to.
- **Growth, land prices and siting for new counties:** those need the satellite series, parcel rolls and elevation. None is needed for a first look.
