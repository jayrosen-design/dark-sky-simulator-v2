# ADR 0022: Single scattering misses a lot of light, but the app keeps it for now

Status: experiment, not reviewed; the app is unchanged · 2026-12-22 (JAY-180)

## Context
The app's kernels count light scattered once. JAY-180 asked for ILLUMINA v2 runs to see whether that is good enough, with a bar of
0.15 mag. The supercomputer isn't available, so this is an independent Monte Carlo in the app's own atmosphere, at 555 nm, for a point source:
[`analysis/multiple_scattering/`](../../analysis/multiple_scattering/README.md).

## What was found
1. **The Monte Carlo is sound.** Light scattered once matches the exact integral within 0.9% from 0.5 to 100 km, and orders 1 to 4 match
   a separate solution without random numbers within 0.6%.
2. **Single scattering misses most of the light far from a lamp.** All light over light scattered once is 1.2–1.4 at 1 km, 1.8–2.9 at 10 km,
   3.3–5.7 at 50 km.
3. **After the brightness scale is fitted again, it fails the bar.** Five of the ten reference sites move by more than 0.15 mag, at most 0.24 (Paynes
   Prairie, brighter).
4. **`engine/garstang.py` has the Earth's curve backwards for the lamp.** Direct uplight is 3% too bright at 10 km, about 30% at 50 km, and 2 to 2.5 times
   at 100 km. Correcting it moves the ten sites by 0.02 mag at most.

## Decision
- **Don't adopt multiple scattering yet. Keep it as an option** in the analysis folder.
- **Correct the curve.** Done the same day: [ADR 0025](0025-earth-curve.md). In this record "shipped" means the model before that fix.

## Why not adopt
Every quoted number would change, and the measurements are split. With both corrections the miss at the ten reference sites goes from 0.38 to
0.40 mag. The median against the 34 public meters goes from +0.30 to +0.20, but making the shipped sky 21% brighter gives +0.19 for the same
loss at the reference sites. With one vote per place the corrected kernel does better than that control (+0.23 against +0.32), on only 14 places.

## Consequences
- The app probably shows Paynes Prairie, San Felasco and Rosemary Hill 0.15–0.24 mag too dark, and downtown Gainesville and Chiefland city about 0.17 too bright,
  if its haze is right. (Against the app as it is since [ADR 0025](0025-earth-curve.md), the five move by 0.17 to 0.25.) This is one likely part of why the model reads darker than the public meters.
- The ordinance results hold: Paynes Prairie would reach 21.35 instead of 21.50, still above 21.2, and gain slightly more (0.89 against 0.79 mag).
- **What would change this:** a second multiple-scattering code that agrees at two or three distances, or sky meters at Paynes Prairie and San Felasco.
  Adopting then also needs ratios for the other four color bands.
- JAY-180 stays open for the ILLUMINA runs. Points to compare: 5, 20 and 50 km, both kernels, summer air.
