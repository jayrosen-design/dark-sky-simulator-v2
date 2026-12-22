# ADR 0025: The Earth's curve had the wrong sign for the lamp

Status: accepted for review · 2026-12-22 (found by the check in [ADR 0022](0022-multiple-scattering-check.md))

## The mistake
Seen from the observer, a lamp *D* away sits *δ* = *D*²/2*R* below level. The model added *δ* to the height of the lit air, for the lamp as
well. But the lamp's own horizon tilts away by *D*/*R*, so for the lamp the same air is *δ* **lower**. The model let light reach
air that is really in the Earth's shadow, through too little haze.

## The fix
In `engine/garstang.py` the emission angle is now cos *θ* = (*h* − *δ*)/*r*, air below the lamp's horizon gets nothing, and haze is added up
along the straight path over a round Earth. The sum now starts 0.1 m above the ground instead of 5 m, which had made very near lamps up to 4%
too dim. Two separate calculations, one of them written only for this check with no shortcuts, agree with the new code within 0.1% from 1 to 100 km.

## What changed
| | Before | After |
| --- | --- | --- |
| Direct uplight from 10 / 50 / 100 km, against the exact sum | 1.03 / 1.36 / 2.49 times (summer) | 1.00 |
| Largest error of the fitted curve, direct / reflected | 7.4% / 5.3% | 3.5% / 3.1% |
| Brightness scale; miss at the ten reference sites | 0.571; 0.38 mag | 0.573; 0.38 mag |
| Paynes Prairie, today → ordinance | 20.70 → 21.50 | 20.72 → 21.51 |
| Rosemary Hill, today → ordinance | 21.60 → 21.84 | 21.62 → 21.86 |
| Chiefland Astronomy Village, today → ordinance | 21.81 → 21.92 | 21.83 → 21.93 |

- No named site moves by more than 0.03 mag. Costs, light counts and the order of the top observatory sites are the same.
- The public meters are no closer: the median stays +0.30 mag, and with one vote per place it goes from +0.42 to +0.43. The fix is
  made because the geometry was wrong, not because it fits better.
- I made it now because the October slides need new numbers anyway, so this costs one correction instead of two.
- Studies finished before this date ([0021](0021-calibration-benchmark.md), 0022, `docs/uf`) used the earlier values.
