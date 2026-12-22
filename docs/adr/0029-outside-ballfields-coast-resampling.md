# ADR 0029: Three mistakes in how outside light and the coast were handled

Status: accepted for review · 2026-12-22 (found by an independent review of the code)

## The mistakes
1. **Ballfields beyond the eight counties burned all night.** Light from outside is modeled as Alachua's lights per home, spread over the homes there.
   Ballfields were folded into that mix without their hours (6 to 10:30 pm), so they counted at 1 to 4 am: half of the outside light. Inside the
   eight counties they were always off by then.
2. **The clarity criterion did nothing.** It should fall from 55% clear nights inland to 50% at the coast. The build found the sea by looking for gaps in the
   elevation data, but that data gives the sea 0 m, so no coast was ever found.
3. **Outside light was drawn up to a quarter of a cell (about 200 m) out of place** on the sky map, because it was enlarged edge to edge instead of cell to cell.

## The fix (`pipeline/build.py`)
Ballfields outside are now a second stock with the same hours as inside. The sea comes from the land-cover map: open water connected to the edge of the map,
the same mask the coastal exclusion already used. Outside light is sampled at each cell's own center, as it already was for the named sites.

## What changed
| | Before | After |
| --- | --- | --- |
| Lake City / Live Oak / Cross City, today | 19.11 / 19.61 / 20.38 | 19.68 / 20.14 / 20.82 |
| Brightness scale; miss at the ten reference sites | 0.573; 0.38 mag | 0.575; 0.38 mag |
| Paynes Prairie, today → ordinance | 20.72 → 21.51 | 20.72 → 21.52 |
| Rosemary Hill, today → ordinance | 21.62 → 21.86 | 21.63 → 21.87 |
| Chiefland Astronomy Village, today → ordinance | 21.83 → 21.93 | 21.83 → 21.94 |
| Public meters, one vote per place | +0.43 mag | +0.44 mag |
| First observatory site | beside Chiefland Astronomy Village (now third) | about 6 km west of Chiefland |

- No named site moves by more than 0.01 mag. Costs, light counts and the growth forecast are the same.
- The regional sky map changes most near towns outside the eight counties, up to about half a magnitude. That feeds the Observatory and Stargaze tabs.
- **The first five observatory sites score 0.784 to 0.777**, so a small correction can reorder them, and this one did. Treat them as a group.
- The Lake City, Live Oak and Cross City figures come from the review, which took the ballfields out of the shipped map with the old brightness scale.
- Studies finished before this date ([0021](0021-calibration-benchmark.md), [0022](0022-multiple-scattering-check.md)) used the earlier values.
