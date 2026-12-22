# ADR 0007: Walking model, counted places and honest error

Date: 2026-12-21. Status: accepted (JAY-204).

## Problem
The app said its walking estimate was "typically ×2.5 off at off-trail counters". Five of those nine counters stand on named
trails (three on the Archer Braid, SW 23rd Terrace, the trail south of Depot Park). The trail map lacked those routes, so the
build treated them as streets. One more, on SW 2nd Avenue, counts only bicycles.

## Decision
- **Map the missing trails** from OpenStreetMap: Depot Park, Downtown Connector, Old Archer Road, SW 23rd Terrace and the Cross
  Campus Greenway. A counter named for a trail counts as a trail counter even where the map has a gap (Archer Braid).
- **Add nine FDOT short-term counts** (2020 to 2022, `publicart/counts.yaml`), read one report at a time. Two are streets.
- **Leave out the bikes-only counter.** Treat the two University Avenue sidewalks as one place.
- **Keep the model's form.** With 24 places there isn't enough evidence to tune its exponents. One scale is fitted, now to every place.
- **Report trails and streets apart**, each place predicted from the other 23. The Activity tab lists every one.
- Weekday and weekend weights now use every City counter that counts walkers. The few street counters are dominated by
  University Avenue, whose weekend average is probably lifted by football games.

## Result
| Predicting a place from the others | Typically off by | Worst |
| --- | --- | --- |
| Trails (20 places) | ×1.65 | ×11.5 (Archer Braid at SW 30th Ave) |
| Streets (4 places) | ×2.9 | ×5.1 (13th St at Union Rd) |
| All 24 | ×1.7 | ×11.5 |

Before the change, the shipped model was typically off by ×2.0 at the nine FDOT places, which it had never seen (worst ×5.1). The new
rule, fitted to City counters alone, was off by ×1.8 there (worst ×5.5). So the gain is real but modest, and it comes from trails.

## What this does not fix
- **Streets are still the weak point.** One flat number for all four streets does as well as the model (×2.6). The model may still
  rank places usefully, but these counts can't show that it does.
- 13th St is the only counted street with as many destinations nearby as downtown, and the model says five times too many people there. That count covers one
  sidewalk in September 2020, so it is probably low. Still, downtown figures, including the Streatery's, may be too high.
- Strava Metro needs a license and an application, and no UF campus counts were found. Neither was requested.

## Next
Ask the City for a short count on the Streatery and one or two downtown streets (already the City talk's request). Each one adds
more than any change to the formula would.
