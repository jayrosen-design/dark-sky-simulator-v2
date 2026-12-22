# ADR 0021: A calibration test fixed before the data, which refuses when there is too little

Status: accepted for the method; **no field data yet, so no result** · 2026-12-22 (JAY-36)

## Context
The app says "uncalibrated" on every screen. Changing that takes evidence that a correction helps at places and on nights it was not
fitted to. No field reading exists yet, so the rules can still be set without knowing what they will favor.

## Decision
[`analysis/calibration/benchmark.py`](../../analysis/calibration/benchmark.py) compares the shipped model with one correction, a single
factor on artificial light. The rules are in the [plan](../observing/calibration-plan.md). The choices that matter:

- **One factor.** Ten or twenty places can't support more, and the pipeline already has exactly this one free number.
- **Hold out place and dark-moon period together.** Nights at one place share its errors, and nights in one period share its weather and season.
- **One vote per place.** Of the 34 public readings, 14 came from one place. Without this, one logger left out all season could pass or fail the gate alone.
- **Resample places, not nights,** for the same reason.
- **Below the minimum, no numbers at all.** A provisional number would be quoted.
- **The code can't reach the public readings or the ten reference values.** The tests check that, and that spoiling a place or a period leaves its
  own predictions where they were.
- **Nothing is written back.** The result is a report for a person to review.

## Alternatives not taken
- **A random split of readings:** repeat readings of one night would land on both sides.
- **Holding out only places:** a hazy month would still be in both the fit and the score.
- **More parameters** (haze, ground reflection, private light): the [bias study](../../analysis/calibration/README.md) shows that the data
  so far can't tell them apart.
- **County from the Stargaze layer:** its cells are twice as wide and on a second grid. The benchmark uses the county layer on the model's own
  grid; the two disagree on about 1% of cells, along the county lines and over open water.

## Consequences
- The three-site pilot will get "insufficient data". Its readings count toward the minimum.
- The minimum of ten places would usually miss a real error of the size suspected. The plan gives the simulated rates; a campaign
  should aim for more places, including bright ones.
- With about ten places, resampling probably gives intervals that are somewhat too narrow. In simulated campaigns with nothing to find, false improvements stayed rare (3 of 900).
- If the current model reaches the gate by itself, the answer is "no held-out improvement", and the badge is a separate decision.
