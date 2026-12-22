# Plan: would one local correction make the model more accurate?

**Written December 22, 2026, before any field reading existed** (JAY-36). It counts as registered from the commit that adds it. The
rules run in [`analysis/calibration/benchmark.py`](../../analysis/calibration/benchmark.py); the reasons are in
[ADR 0021](../adr/0021-calibration-benchmark.md).

**The question.** At places and on nights it was not fitted to, does the model come closer to sky-quality meters when its
artificial light is multiplied by one number?

## Rules
| | |
| --- | --- |
| **Readings** | Accepted by `ingest.sqm` ([rules](README.md)) and taken from 1 to 4 am. No public readings and none of the ten reference values |
| **Place** | Stations within 2 km of each other, in a chain if need be, are one place. Only places in Alachua and Levy count |
| **Value** | One per place and night: the median reading. A place needs at least 3 nights; places with fewer are left out |
| **Current model** | The shipped sky, unchanged, sampled where the readings were taken |
| **Correction** | One factor on the artificial light, least squares on magnitudes. The natural sky stays as it is |
| **Weights** | Every place has one vote, in the fit and in the scores, however many nights it has |
| **Held out** | Each value is predicted by a fit that used neither its place nor its half of the dark-moon periods (odd and even periods take turns) |
| **Scores** | Model minus meter, in mag/arcsec²: bias, mean miss (MAE), typical miss (RMSE) and R², for both models; the first three for each place too |
| **Uncertainty** | 95% interval for the change in RMSE, from 10,000 resamplings of whole places |
| **Minimum** | 5 places in each county, and at least 5 places behind every fit. Below that: no fit, no error, only the reasons |

## Answers it can give
1. **Insufficient data.** Below the minimum.
2. **No held-out improvement.** The interval includes zero, or the correction does worse.
3. **Improves, but misses the gate.** Better, but the RMSE is over 0.25 mag or R² is under 0.85.
4. **Meets the gate, needs scientific review.** Better, with an RMSE of 0.25 or less and an R² of 0.85 or more.

None of them changes the app, its data or its "uncalibrated" badge. Someone qualified has to review the evidence first.

The report also says whether the current model reaches the gate's numbers by itself. If it does and the correction doesn't
help, the answer is still number 2, and what to do with the badge is a decision for people.

## Conduct
- Fix the end date of the campaign before its first night. Checking whether there is enough data gives nothing away, because the
  answer has no numbers in it. Once there is enough, score **once**, after the end date.
- Freeze the model before the first night ([baseline](../baseline/README.md)). The report records the checksum of the sky it scored.
- Never drop a night or a place after seeing its error. If a reading was bad, the reason has to be one `ingest.sqm` would give.
- To change a rule, add a dated line here that says what, why, and whether anyone had seen results.
- Report every run, including the ones that find nothing.

## The minimum is enough to run it, not to find much
I tried it on made-up campaigns in which the real artificial light was 1.4 times the model's, each place was off by its own 0.2 mag, and
each night by 0.1 mag:

| Places | How often it finds the improvement |
| --- | --- |
| 10, picked at random | about 1 time in 10 |
| 20, picked at random | about 3 in 10 |
| 30, picked at random | 4 to 5 in 10 |
| 12, most of them in towns | about half |

- **More nights barely help:** 9 per place did about as well as 3. More places do.
- **Brighter places help.** Across most of Levy County the modeled sky is so dark that 1.4 times the artificial light changes it by
  less than 0.1 mag. Choose places across the whole range, from downtown Gainesville to the darkest.
- With no real error to find, it reported an improvement in 3 of 900 campaigns.

So "no held-out improvement" from a small campaign doesn't show that the model is right.

## What it can't tell
- Whether the meters agree. Read them side by side first; an offset between two meters looks like a difference between places.
- Why the model is off. One factor can hide a wrong lamp count, haze or natural sky.
- Anything outside 1 to 4 am, or at a place with a light nearby.
- R² depends on the spread of places: with downtown Gainesville included, 0.85 is easy to reach. The RMSE is the harder test.

## Privacy
The report goes beside the input file, in `data_private/`. A station is named only if every reading there allows it; otherwise it is
"Place A", with no county. No position, date, reading or modeled value is written. The two errors shown for a private place do hint at how
bright its modeled sky is, so ask the observer before sharing even that row.

## Changes
None yet.
