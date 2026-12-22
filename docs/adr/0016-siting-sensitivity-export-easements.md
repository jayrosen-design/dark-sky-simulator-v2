# ADR 0016: Weight sensitivity, shortlist export, and private easements in the siting score

Status: sensitivity and export accepted; **easement scoring is an open decision** · 2026-12-21

## Context
The Observatory tab ranked 20 sites without saying how much the order depends on the weights (PRD B-04) or giving a
reviewer a file to take away (B-05). Building the export also showed that the top site scored full marks for land
(1.0, "public/conservation") while 0% of its parcels are publicly owned.

## Decision
**Sensitivity (`web/src/engine/sensitivity.ts`).** Each weight's share moves by ±20%, one at a time, and the other
shares are rescaled so they still sum to 1. A weight at 0% can't be tested this way and is listed as not tested. For
each shortlisted site the panel reports its rank range and how many tests kept it in the top five; ties share the better
rank. The shortlist is held fixed while it is re-scored, so a rank always means "of these 20", and a second count records
whether a fresh map-wide search finds the site again. RHO and CAV are scored alongside. Excluded cells (ADR 0014) have no
score under any weights. The counts describe these 16 tests; they are not probabilities.

**Export (`web/src/engine/sitingExport.ts`).** A GeoJSON file with each site's outline and scorecard plus RHO and CAV, and
a one-page PDF. Both hold the weights, data vintages, exclusion rules and caveats, and no timestamp, so the same data and
weights always give the same file. Private owner names are left out. PRD B-05 also asks for a DOCX memo; that is not built.

**Easements.** Florida Natural Areas Inventory's conservation layer includes conservation easements and mitigation banks
on private land (389 of the 1,267 records in our window). PRD Section 3 lists easements under "land availability and
protection", because protected neighbors limit sprawl, so the score is unchanged. The cells are now a separate layer
(`easement`), and the panel, GeoJSON and PDF flag any shortlisted site that touches one.

## Open decision
Should private land under an easement score 1.0 (protected, the PRD reading) or like other private farmland (0.6)? An
easement usually limits new buildings, so a site *on* one may not be usable, while a site *beside* one benefits. The
setting is `private_easement.score` in `seed/mcda_defaults.yaml`; rebuild after changing it.

Scoring those cells by their parcel class instead changed the land score of 102 of the 6,344 usable cells:

| | PRD reading (current) | Scored as private land |
| --- | --- | --- |
| #1 | 29.379, −82.837, beside Chiefland Astronomy Village; best cell on an easement | 29.496, −82.787, between Chiefland and Bronson |
| The site beside Chiefland | #1, tests put it 1st to 3rd | #2, tests put it 1st to 5th; its best cell is still on the easement |
| Shortlisted sites whose best cell is on an easement | 3 of 20 | 2 of 20 |
| Rosemary Hill | below all 20 in every test | below all 20 in every test |
| Chiefland Astronomy Village | scores as high as #6, tests put it 3rd to 9th | scores as high as #6, tests put it 3rd to 8th |

Figures recomputed on 2026-12-21 after the reference sites were moved (ADR 0017).

## Consequences
- With the default weights, the first two stay in the top five in all 16 tests and the next three in 14. The first five
  scores run from 0.778 to 0.769, so present them as a group, not as a winner.
- A benchmark is one cell and a shortlisted site is the mean of at least four of the best cells on the map, so the search
  favors the shortlist by construction. "Rosemary Hill scores lower" is not a finding about its sky.
