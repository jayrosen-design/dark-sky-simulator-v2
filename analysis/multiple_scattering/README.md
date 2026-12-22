# How much light does single scattering miss?

**Note, 2026-12-22:** the mistake in the Earth's curve found here has since been fixed ([ADR 0025](../../docs/adr/0025-earth-curve.md)). "The app" and
"shipped" below mean the model before that fix; the app now matches the column "Curve corrected". `app_effect.py` run today
would give that column for "shipped" too, within 0.01 mag (a later fix to light from outside the eight counties, [ADR 0029](../../docs/adr/0029-outside-ballfields-coast-resampling.md)).

A check on the app's sky-brightness formula (JAY-180). The app does not use it, and nobody else has reviewed it. The ticket asked for
ILLUMINA v2 on a supercomputer, which isn't available. **This is my own Monte Carlo, not ILLUMINA**: no terrain, no clouds, one
wavelength (555 nm) and one lamp at a time.

## The short answer
- The app counts light that scatters once on its way to your eye. In the app's own air, light that scatters more than once adds
  17–40% at 1 km, roughly doubles or triples the total at 10 km, and matters more the farther the lamp.
- Most of that is hidden, because one brightness scale is fitted to ten reference sites. What is left moves those sites by up to 0.24 mag, and
  5 of the 10 by more than the ticket's 0.15 mag. **Single scattering does not pass the ticket's bar.**
- Measurements don't settle whether the fuller sum is better for this app: it is closer to the public meters and slightly farther from the reference sites.
- The check also found a mistake in how the app handles the Earth's curve. It makes direct uplight from 50 km about 1.3 times too bright and
  from 100 km 2 to 2.5 times. At the ten sites this moves nothing by more than 0.02 mag.

## Does the Monte Carlo work?
It has to pass these before anything else counts. 40 million photons a season; distances from 0.5 to 100 km; both terms and both seasons.

| Check | Result |
| --- | --- |
| Light scattered once, against `engine/garstang.py` on a flat Earth | within 0.6% from 5 km out. Nearer, the app is up to 4.4% low for direct uplight, because its sum starts 5 m above the ground |
| Light scattered once, against the exact sum for a round Earth | within 0.9% everywhere (Monte Carlo error about 0.3% at worst) |
| Light scattered 1, 2, 3 and 4 times, added over all distances, against a layer-by-layer solution with no random numbers | within 0.6%, and never more than 2.4 standard errors apart |
| Light scattered once, against `engine/garstang.py` **as shipped** | **fails beyond about 10 km: the app is wrong** |

App divided by the exact sum, as shipped:

| Distance | Direct, summer | Direct, winter | Reflected, summer | Reflected, winter |
| --- | --- | --- | --- | --- |
| 10 km | 1.03 | 1.02 | 1.01 | 1.00 |
| 20 km | 1.10 | 1.07 | 1.01 | 1.01 |
| 50 km | 1.36 | 1.28 | 1.06 | 1.07 |
| 100 km | 2.49 | 1.96 | 1.28 | 1.27 |

The reason: seen from the observer, a lamp *D* away sits *D*²/2*R* below level, and the app adds that to the height of the lit air. But a lamp's own
horizon tilts away too, so for the lamp the air is *D*²/2*R* **lower**, not higher. So in the app the light crosses too little haze, and
reaches air that is really in the Earth's shadow. It is fixed now.

## All light divided by light scattered once
Ground reflection at the app's 15% is included. Monte Carlo errors are 0.4% or less.

| Distance | Direct, summer | Direct, winter | Reflected, summer | Reflected, winter |
| --- | --- | --- | --- | --- |
| 0.5 km | 1.14 | 1.10 | 1.26 | 1.16 |
| 1 km | 1.25 | 1.17 | 1.40 | 1.24 |
| 2 km | 1.46 | 1.29 | 1.61 | 1.36 |
| 5 km | 2.03 | 1.60 | 2.02 | 1.57 |
| 10 km | 2.87 | 1.98 | 2.48 | 1.80 |
| 20 km | 4.15 | 2.53 | 3.21 | 2.20 |
| 32 km | 4.94 | 2.94 | 4.07 | 2.66 |
| 50 km | 5.45 | 3.27 | 5.66 | 3.47 |
| 100 km | 6.33 | 3.72 | 11.85 | 6.35 |

Light the sky sends down and the ground sends back up is a small part: with a black ground every ratio is 0.3–4% lower.

**Against Garstang.** His 1989 correction for light scattered twice multiplies the light reaching each point by
1 + (haze depth) + (air depth)/3 along the path from the lamp. I read it as eq. 20 of
[Cinzano, Falchi & Elvidge (2000)](https://arxiv.org/pdf/astro-ph/0003412), who credit Garstang (1989a); I did not read Garstang's own papers.

| Summer | Direct: his | Direct: mine, two orders | Direct: mine, all | Reflected: his | Reflected: mine, two orders | Reflected: mine, all |
| --- | --- | --- | --- | --- | --- | --- |
| 1 km | 1.16 | 1.21 | 1.25 | 1.19 | 1.33 | 1.40 |
| 10 km | 2.08 | 2.00 | 2.87 | 1.52 | 1.85 | 2.48 |
| 32 km | 2.54 | 2.45 | 4.94 | 1.77 | 2.26 | 4.07 |

For direct uplight his correction and my first two orders agree within 9% out to 50 km. For reflected light his is lower. Neither shortcut covers the third
and later orders, which matter past a few kilometers.

## What it does to the app
Four full offline builds in temporary folders, each with the brightness scale fitted again. The first reproduces the shipped numbers exactly.

| | Shipped | Curve corrected | All scattering added | Both | Shipped, just made 21% brighter |
| --- | --- | --- | --- | --- | --- |
| Miss at the ten reference sites (RMSE) | 0.380 | 0.381 | 0.404 | 0.404 | 0.405 |
| 34 public meters: median, model minus reading | +0.30 | +0.30 | +0.18 | +0.20 | +0.19 |
| The same, one vote for each of 14 places | +0.42 | +0.43 | +0.19 | +0.23 | +0.32 |
| Average miss per place | 0.77 | 0.78 | 0.63 | 0.66 | 0.70 |

The last column is a control. The model reads dark, so anything that brightens it looks better against the meters. Brightening alone
matches the gain in the median and more than half of the gain per place. The rest comes from the change with distance.
The meters were never used in a fit.

| Site (mag/arcsec²) | Shipped | Curve corrected | Both | Change |
| --- | --- | --- | --- | --- |
| Downtown Gainesville | 18.20 | 18.19 | 18.37 | **+0.17** |
| Suburban Gainesville | 18.98 | 18.97 | 19.01 | +0.04 |
| Paynes Prairie | 20.70 | 20.72 | 20.47 | **−0.24** |
| San Felasco | 20.61 | 20.62 | 20.40 | **−0.21** |
| Newberry | 20.34 | 20.33 | 20.41 | +0.07 |
| Chiefland Astronomy Village | 21.81 | 21.83 | 21.72 | −0.09 |
| Rosemary Hill | 21.60 | 21.62 | 21.45 | **−0.15** |
| Chiefland city | 20.33 | 20.32 | 20.50 | **+0.17** |
| Bronson | 20.79 | 20.78 | 20.87 | +0.08 |
| West of US 19 | 21.71 | 21.73 | 21.63 | −0.09 |

**Groveland-style ordinance** (Alachua and Levy, public and private lights):

| | Shipped | Both |
| --- | --- | --- |
| Paynes Prairie | 21.50 (+0.79) | 21.35 (+0.89) |
| Rosemary Hill | 21.84 (+0.24) | 21.75 (+0.30) |
| Chiefland Astronomy Village | 21.92 (+0.11) | 21.87 (+0.15) |
| Chiefland city | 21.21 (+0.88) | 21.30 (+0.80) |

The conclusions hold: Paynes Prairie still passes 21.2, and the ordinance helps dark sites a little more than the app says.

## Recommendation: keep it as an option, don't adopt it yet
- **The physics is clear, for this air.** Two separate methods agree on it.
- **The benefit is not.** The reference sites get slightly worse, the meters better, and 14 places can't decide it.
- Adopting would change every number the project quotes. That needs a second code (ILLUMINA or another) at two or three distances, or
  sky meters at middle distances. Paynes Prairie and San Felasco would show it best.
- **Correct the Earth's curve.** It was a plain mistake, worth 0.02 mag at most at the ten sites. Done.

## What could be wrong
- **Haze.** The app's haze absorbs nothing, which makes repeat scattering as strong as it can be. I tried 6% absorption once, in a scratch copy: Paynes
  Prairie came out 20.48 instead of 20.47. Different turbidity would matter more; I didn't try it.
- **Color.** The ratios are for green light. Blue scatters more: added over all distances, direct uplight gains a factor of 3.0 at 415 nm against
  2.2 at 555 nm. Adopting this would need new color factors, and white LEDs would probably come out worse.
- **The meters** were mostly read in the evening, when more lights are on than the app assumes, so part of the gain may be for the wrong reason.
- **Small lamps on open ground.** Buildings and trees that block low light are left out here, as they are in the app.

## Run it
```bash
.venv/Scripts/python -m analysis.multiple_scattering.run           # the checks and ratios, 2.5 minutes, 4 cores
.venv/Scripts/python -m analysis.multiple_scattering.app_effect    # the four builds, about 3 minutes
.venv/Scripts/python -m pytest tests/test_multiple_scattering.py
```
[montecarlo.py](montecarlo.py) follows the photons, [reference.py](reference.py) holds the sums it is checked against, and [results.json](results.json) has every figure above
except those marked as tried once and the blue-light factors, which come from `whole_plane` in reference.py.
