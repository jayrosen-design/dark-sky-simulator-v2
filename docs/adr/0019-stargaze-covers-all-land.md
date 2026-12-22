# ADR 0019: Stargaze gets its own layers, covering all land

Status: accepted · 2026-12-21

## Context
The Stargaze tab read the observatory siting layers. When [ADR 0014](0014-siting-water-wetland-exclusion.md) (October 20, 2026) blanked every
cell unfit for an observatory, Stargaze silently lost them too: 20,728 of the 27,072 land cells in the 11 counties. Since then:

- a click on any of those cells, or on land outside the region, said "That point is open water";
- blank cells counted as water, so "open water in X% of directions" and the open-views score were wrong next to them;
- the sky map had holes, and the best spots came only from land within about 90 minutes' drive of UF.

A keyboard test for the accessibility audit landed on one of those cells and exposed it. No test had covered the real map.

## Decision
- The build writes `stargaze_b.bin` (sky, 2034 sky, horizon, road distance and land layers for **all** land in the 11 counties) and
  `stargaze_b_codes.bin` (each cell's county and ground: dry, low or flood-prone, mostly wetland, open water). Water is where USGS
  elevation has no data (the Gulf) or more than half the cell is NLCD open water. The siting files are unchanged, byte for byte.
- Best spots leave out open water and cells that are mostly wetland. "Buy property" also leaves out low and flood-prone ground, by the ADR
  0014 rules. Drive time from UF no longer limits anyone.
- Private land under a conservation easement is no longer called public land. It scores the same as public conservation land in the siting layer
  (ADR 0016), so the report told people to check "the agency's rules" and the camping list favored it. The easement layer now keeps them apart.
- A spot report works on any land in the region and says when the ground is wetland or flood-prone. Water and places outside the 11 counties
  each get their own message.

## Consequences
- The best-spot lists change: many are now in Madison, Columbia, Hamilton and Lafayette counties, which are darker but farther from UF.
- The Stargaze tab downloads about 375 KB of its own instead of the siting layers.
- A cell is about 0.8 by 0.9 km, so a "mostly wetland" cell can hold a good dry road, and a dry one can hold a pond.
