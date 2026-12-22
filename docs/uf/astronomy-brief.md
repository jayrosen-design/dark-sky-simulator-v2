# Dark Sky Simulator: a one-page brief for UF Astronomy

**Draft, December 22, 2026. Not sent.** By Jay Rosen. [Jay: confirm the affiliation line.] UF Astronomy hasn't reviewed or
sponsored this. Every modeled number is an uncalibrated planning projection.

**What it does.** It estimates how bright the night sky is overhead in eight North Florida counties, and how that would change with
different outdoor lighting. It places lights from public data, scatters their light once through the air (Garstang 1986) and fits one overall scale. Brightness is in mag/arcsec²: **a larger number is a darker sky.**

**Against real readings.** I compared it with 34 public Globe at Night meter readings that were never used to set the model.

![Model minus meter for 34 public sky-meter readings. Most dots are above zero, so the model is usually darker than the meter](residuals.svg)

- The model is a median **0.30 mag too dark**: the real sky was about 1.3 times brighter. With one vote for each of the 14 places it is **0.44 mag**.
- Near Rosemary Hill there are only three readings (2015 to 2017). The model is a median 0.66 mag darker.
- The scale rests on ten reference values, including 21.45 for Rosemary Hill. I can't trace any of them to a published reading.
- My first check of light that scatters more than once, not yet reviewed, would put Rosemary Hill at about 21.45 instead of 21.63.

**The growth forecast is barely better than "no change".** Scored on 2024 data it never saw, its typical error was 21.1%, against 21.7% for
"no change", and it was no better on total light. It has some skill at ranking which places grow faster (correlation 0.35).

## Two separate questions
- **Protecting Rosemary Hill.** The model says 21.63 today, and 21.80 if all of Levy County's lights were shielded, warmer and dimmed. With no
  action it says 21.57 in ten years, which rests on the weak forecast above.
- **Exploratory siting.** A map tool ranks land for a possible future observatory. It is a planning exercise, not a UF plan. It says nothing about
  whether Rosemary Hill should move, and its scores can't compare Rosemary Hill with the shortlist.

## What I'm asking for
1. **Observing conditions:** how dark does the work at Rosemary Hill need the sky to be, and in which directions?
2. **Data:** any past sky-quality readings from Rosemary Hill, with dates. This, or a 20-minute conversation, would be enough to start.
3. **A small comparison study:** three Levy County sites, with success defined before anyone observes ([draft protocol](../observing/uf-pilot-protocol.md)).

## What UF would receive
A short report of model against meter at each site, whatever it shows. The readings, including refused ones with reasons. The code and the exact
model version tested. Authorship and data ownership would be agreed before the first night.

[UF page of the app](https://dark-sky-simulator-v2.vercel.app/dark-sky/#t=uf) ·
[accuracy](https://dark-sky-simulator-v2.vercel.app/dark-sky/#t=accuracy) · [every reading](../sanity_check.md) · [methods draft](../methods/report.md)

<!-- Sources: docs/sanity_check.md (34 readings, 14 places, medians); web/public/dark-sky/data/engine.json (sites.RHO-Dome1.sqm_near, growth_model);
docs/baseline/levy-scenario.json (21.63, 21.80, 21.58); docs/adr/0016 (benchmarks are not comparable with the shortlist); docs/adr/0017 (reference values);
analysis/multiple_scattering/README.md (21.45). Plot: python docs/uf/residuals.py -->
