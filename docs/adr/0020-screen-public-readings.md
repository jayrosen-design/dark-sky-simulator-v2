# ADR 0020: Public sky readings must be readings of the night sky

Status: accepted · 2026-12-22 (JAY-36, first part)

## Context
The accuracy check compared the model with 53 Globe at Night meter readings, screened only for cloud. Working out where the Sun and Moon
were showed that 13 were made in daylight or twilight (one at 12:15 pm) and 5 with the Moon up, and one was darker than a sky can be.
The project already refuses its own volunteers' readings for these reasons (`ingest/sqm.py`).

## Decision
Public readings pass the same rules: Sun at least 18 degrees down, Moon down, and 14 to 22.3 mag/arcsec² for a meter. The rules live in
`engine/night.py`, which both checks use. Eye estimates get the Sun and Moon rules too. `docs/sanity_check.md` counts what was left out and why.

## Results
| Model minus observed | Before (53 readings, 23 places) | After (34 readings, 14 places) |
| --- | --- | --- |
| Median | +0.33 mag | +0.30 mag |
| Spread (MAD) | 0.44 mag | 0.36 mag |
| One vote per place | +0.68 mag | +0.42 mag |
| After midnight (11 readings) | +0.20 mag | +0.20 mag |

The conclusion holds: the model reads somewhat dark. The fit never used these readings, so no modeled sky value changed.

## Still open in JAY-36
- Readings before 11 pm run +0.61 mag (15) and later ones +0.23 (19). Lights that go off late could explain that, but the places differ too.
- Haze, ground reflection, private light and natural sky were each changed in a rebuild. None removes the bias (+0.24 to +0.39 mag after
  the refit), and 34 readings can't tell them apart ([bias study](../../analysis/calibration/README.md)).
- The benchmark for a fitted correction is written ([ADR 0021](0021-calibration-benchmark.md)) and waits for field readings.
