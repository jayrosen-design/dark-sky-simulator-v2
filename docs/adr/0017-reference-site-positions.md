# ADR 0017: Reference sites moved to checked positions

Status: later changed slightly by [ADR 0025](0025-earth-curve.md) (21.51 for the ordinance) · accepted for this build, **Jay to confirm** (it changes figures quoted in the October 2026 talk) · 2026-12-21

## Context
PRD 6.5 lists ten reference sites with approximate coordinates marked "must be verified". One brightness scale is fitted to
all ten, so a point in the wrong place shifts every value on the map. I checked each point against published sources.

| Site | Was | Now | Moved | Source |
| --- | --- | --- | --- | --- |
| Rosemary Hill Observatory | 29.40, −82.59 | 29.4017, −82.5866 | 0.4 km | Minor Planet Center station 831 as listed by MPECWatch ("County: Levy County"); Clear Sky Chart agrees to 0.1 km |
| Chiefland Astronomy Village | 29.40, −82.86 | 29.4083, −82.8603 | 0.9 km | The club's own published GPS position |
| Paynes Prairie Overlook | 29.580, −82.300 | 29.5741, −82.3350 | 3.4 km | US 441 observation boardwalk (Florida Hikes). The old point was in the middle of the prairie |
| San Felasco Hammock entrance | 29.680, −82.420 | 29.7146, −82.4609 | 5.5 km | South trailhead on Millhopper Road (Florida Hikes). The old point was about 2.6 km outside the park |

Downtown Gainesville, Chiefland and Bronson match the USGS place-name points. Two points were left where they are and
renamed for what is there: "Newberry rural control" is the center of Newberry, and "US 19 corridor south of Chiefland" is
about 3.3 km west of the highway.

## Decision
Use the checked positions. Each site in `counties/*/manifest.yaml` has a `position` note saying where its point came from,
starting with UNCONFIRMED when it may not be the named place; the app's Sites tab shows it under each site. The reference magnitudes are
unchanged.

**A second fault, found on the way.** Inside the overlay rings, sports lights shared one light map with every other light.
After the fields switched off at night, their share of the map still pulled neighborhood light toward ballfields. Lights
with their own hours now have their own ring layer (`ring|site|k|Sports`).

## Results
| | Before | Rosemary Hill and Chiefland moved, sports fixed | All four moved (this build) |
| --- | --- | --- | --- |
| Brightness scale (alpha) | 0.460 | 0.467 | 0.571 |
| Typical miss at the ten sites (RMSE) | 0.46 mag | 0.47 mag | 0.38 mag |
| 53 public meter readings, never fitted: median | +0.52 mag | +0.51 mag | +0.33 mag |
| The same, one vote per place | +0.78 mag | +0.77 mag | +0.68 mag |
| Paynes Prairie | 20.98 | 20.97 | **20.70** |
| Rosemary Hill | 21.69 | 21.66 | 21.60 |
| Chiefland Astronomy Village | 21.86 | 21.84 | 21.81 |
| San Felasco | 19.57 | 19.56 | 20.61 |

Later the same night 19 of the 53 were left out (ADR 0020), which gave +0.30 and +0.42 mag.

The San Felasco correction does most of the work: its old point sat near suburban light while its reference value describes a
darker place, and the fit had been dimming the whole region to make up for it. The public readings played no part in the
choice of positions, and they agree better with the new ones.

**Which Paynes Prairie overlook?** The PRD doesn't say, and the answer matters more than the fit does. With the point at
each candidate and the scale refitted:

| Point | Paynes Prairie |
| --- | --- |
| La Chua trailhead | 20.25 |
| US 441 boardwalk (used) | 20.70 |
| Old point, middle of the prairie | 20.82 |
| Bolens Bluff | 20.94 |
| Wacahoota Road entrance (visitor center) | 21.18 |

## Consequences
- The one-click ordinance now takes Paynes Prairie from 20.70 to 21.50, not 20.98 to 21.62. The gain is larger (+0.80
  against +0.64) from a brighter start. Rosemary Hill starts at Bortle 4, as the PRD rates it, and reaches Bortle 3.
- The October 2026 talk and poster keep the old figures. ADRs 0011, 0014 and 0015 quote the values of their dates.
- The top observatory site is the same place, 29.379, −82.837.
- **Still open:** no published reading was found behind any of the ten reference magnitudes. Newberry (−0.66 mag) is the
  worst fit, which is what you'd expect if a rural value was pinned to a town center. Leaving it out would give RMSE 0.32
  and Paynes Prairie 20.61. I kept it, because dropping points that disagree would make the fit look better than it is.
- The two Florida Hikes positions and the station 831 entry were read from secondary sources (the state park and Minor
  Planet Center sites refuse automated reading). A person should check them once.
- The Chiefland field is for members. Its position is public because the club publishes it.
