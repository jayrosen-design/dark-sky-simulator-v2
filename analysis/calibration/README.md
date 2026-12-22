# Calibration: the test, and why the model reads dark

**Note:** the bias study used the model as it was before the Earth's-curve fix of 2026-12-22
([ADR 0025](../../docs/adr/0025-earth-curve.md)). That fix leaves the median at +0.30 and moves one vote per place from +0.42 to +0.43; [ADR 0029](../../docs/adr/0029-outside-ballfields-coast-resampling.md) makes it +0.44.

Two pieces of JAY-36. The app uses neither, nobody has reviewed them yet, and the model stays uncalibrated.

## 1. The test for a local correction
[benchmark.py](benchmark.py) asks whether multiplying the model's artificial light by one number brings it closer to sky meters, at places
and on nights the number was not fitted to. The rules were written before any reading existed: [plan](../../docs/observing/calibration-plan.md),
[ADR 0021](../../docs/adr/0021-calibration-benchmark.md). **No field readings exist yet, so there is no result.**

```bash
.venv/Scripts/python -m analysis.calibration.benchmark data_private/sqm/my-readings.csv     # writes .calibration.json, .md and .svg beside it
.venv/Scripts/python -m pytest tests/test_calibration.py
```

With too little data it gives the reasons, no numbers, and exit code 2.

## 2. Why does the model read darker than the public meters?
Against 34 public readings from 14 places the model is a median 0.30 mag darker (0.42 with one vote per place). The tests above never
use these readings. Here I rebuilt the whole model with one assumption changed at a time ([bias.py](bias.py), [results.json](results.json)).

Every build refits one brightness scale to the ten reference values, which can hide a change that brightens or dims everything. So the
table shows the bias before and after that refit. "Undone" is how much of the average shift the refit took back; over 100% means it overshot.

| Changed | Median bias before the refit | After it | One vote per place, after | RMSE at the ten references | Undone |
| --- | --- | --- | --- | --- | --- |
| as shipped | +0.30 | +0.30 | +0.42 | 0.38 | – |
| clear air, turbidity 2.0 / 2.0 | +0.24 | +0.25 | +0.30 | 0.39 | 6% |
| hazy air, turbidity 5.0 / 5.0 | +0.39 | +0.39 | +0.54 | 0.41 | 4% |
| ground reflects 8% | +0.49 | +0.24 | +0.37 | 0.37 | 126% |
| ground reflects 25% | +0.17 | +0.34 | +0.46 | 0.39 | 116% |
| half the private light | +0.46 | +0.30 | +0.43 | 0.42 | 135% |
| twice the private light | +0.16 | +0.32 | +0.45 | 0.35 | 123% |
| natural sky 21.8, not 22.0 | +0.21 | +0.27 | +0.36 | 0.36 | 46% |

Shipped values: turbidity 3.5 in summer and 2.5 in winter, 15% reflection, natural sky 22.0. "Private light" is homes and businesses,
and the light outside the two counties moves with it.

**What this shows**
- **None of these changes removes the bias.** After the refit it stays between +0.24 and +0.39.
- **Ground reflection and private light mostly act as brightness.** They move the bias by up to 0.2 mag alone, and the refit undoes all of it.
- **Haze is different.** It changes how far light carries, so the refit can't hide it. Clearer air brings the model closer to the
  meters, but by about 0.05 mag, or 0.12 with one vote per place.
- **The public readings and the ten reference values disagree with each other.** Bringing the median to zero takes 1.84 times the
  artificial light, and that raises the miss at the reference sites from 0.38 to 0.61 mag. No published reading was found behind the reference values
  ([ADR 0017](../../docs/adr/0017-reference-site-positions.md)), so either set could be the one that is off.

### Season and time of night (as shipped)
| Readings | Count | Places | Median bias | One vote per place |
| --- | --- | --- | --- | --- |
| May to October | 23 | 6 | +0.27 | +0.28 |
| November to April | 11 | 8 | +0.61 | +0.57 |
| before 11 pm | 15 | 11 | +0.61 | +0.61 |
| 11 pm to 1 am | 13 | 6 | +0.23 | +0.21 |
| 1 to 4 am, the hours the model describes | 6 | 2 | +0.15 | +0.15 |

Lights that go off late would explain part of this, but the model's own evening sky, with sports lights on, doesn't. For the 15 readings
before 11 pm it lowers the bias from +0.61 to +0.54 with one vote per place, and it makes the place with the most readings 2.2 mag
brighter, far brighter than its meter read. Either the model makes the sports
lights near there too strong, or they were off on those nights.

### What 34 readings from 14 places can't settle
- **How large the bias is.** Resampling places puts the median between +0.19 and +0.68 mag. The model probably does read dark; every
  difference in the first table is smaller than that range.
- **Season.** No place was read in both seasons, so season and place can't be separated.
- **Time of night.** Only one place was read both before and after 11 pm, and two of its four early readings can't be trusted (next point).
- **Bad readings that look possible.** One place holds 14 of the 34, and its bias runs from −1.74 to +0.99 mag. The two lowest
  are from October 15, 2014: the meter read 21.89 and 22.16 where other nights read 19.4 to 20.8. Probably a covered meter or a typing error, but no rule refuses them.
- **Which assumption is wrong.** Several could be, in opposite directions. Only readings from 1 to 4 am at many places, made with
  meters that have been compared, can tell. That is what the plan in part 1 is for.

```bash
.venv/Scripts/python -m analysis.calibration.bias      # nine builds in temporary folders, about five minutes; writes results.json
```
