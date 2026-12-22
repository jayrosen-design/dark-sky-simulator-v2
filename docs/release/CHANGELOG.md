# Changelog

**Draft, December 22, 2026.** Every modeled sky value is an uncalibrated planning projection. A larger magnitude is a darker sky.

## December 22, 2026: changes since October 26
Everything below came after commit `7eca71a` (October 26, 2026), in about 160 changed and 190 new files. It has no version number or release yet.

### Numbers that changed
| | October 26 | December 22 | Why |
| --- | --- | --- | --- |
| Paynes Prairie today | 20.98 | 20.72 | Four of ten reference points were in the wrong place ([ADR 0017](../adr/0017-reference-site-positions.md)); the last 0.01 to 0.02 is the Earth's curve ([ADR 0025](../adr/0025-earth-curve.md)) and outside ballfields ([ADR 0029](../adr/0029-outside-ballfields-coast-resampling.md)) |
| Rosemary Hill today | 21.69 | 21.63 | Same |
| Chiefland Astronomy Village today | 21.86 | 21.83 | Same |
| Paynes Prairie, largest ordinance scenario | 21.62 | 21.52 | Same |
| Brightness scale; typical miss at the ten sites | 0.460; 0.46 mag | 0.575; 0.38 mag | Same |
| Model minus public meters, median | +0.52 (53 readings) | +0.30 (34 readings) | Positions, then readings made in daylight, twilight or moonlight left out ([ADR 0020](../adr/0020-screen-public-readings.md)) |
| Growth forecast against "no change", typical error | 21.2% against 21.2% | 21.1% against 21.7% | Scored the way the map uses it ([ADR 0023](../adr/0023-growth-forecast-benchmark.md)) |
| Payback, largest ordinance scenario | 18.6 years | 19.2 years | No credit for dimming on Duke's unmetered rate |
| Step-test flags that may be chance | about 29 | about 370 | Years aren't independent ([ADR 0018](../adr/0018-monthly-change-experiment.md)) |

### Privacy
- One private trust's name is out of the observatory land data. The tax roll codes its parcel as county land, so the export had named it. Owners are
  now named only when they read like a public body, and a test checks the shipped file.

### Added
- **Accuracy tab:** what is measured, inferred and assumed, and how the model compares with public readings.
- **Levy and UF tabs**, with one-page briefs for Levy County and Alachua County, still drafts.
- **Save and compare:** name scenarios, open them again and see them side by side, in the Dark Sky and Public Art apps. Nothing leaves the browser
  ([ADR 0028](../adr/0028-saved-scenarios-without-a-server.md)).
- **Observatory tab:** how each site's rank moves when a weight changes by 20%, a flag for conservation easements, and the shortlist as GeoJSON and PDF ([ADR 0016](../adr/0016-siting-sensitivity-export-easements.md)).
- **Baseline:** checksums for every input and output, and one saved scenario ([docs/baseline](../baseline/README.md)).
- **Sky-meter readings:** an importer, a draft pilot protocol and a calibration plan fixed before any reading exists ([ADR 0021](../adr/0021-calibration-benchmark.md)).
- **Studies the app doesn't use, not reviewed:** monthly change ([ADR 0018](../adr/0018-monthly-change-experiment.md)), repeated scattering ([ADR 0022](../adr/0022-multiple-scattering-check.md)), growth forecasts ([ADR 0023](../adr/0023-growth-forecast-benchmark.md)).
- A UF brief, a campus proposal, a methods draft and these release notes.
- A one-page list of what an Alachua County lighting code would have to decide ([docs/policy-5.3.7](../policy-5.3.7/README.md)), the data gaps and how much each matters
  ([docs/data-gaps.md](../data-gaps.md)), hosting options, and a proposal for a digital twin ([ADR 0027](../adr/0027-digital-twin.md)).
- A command that drafts a data package for a new Florida county, outside the app ([ADR 0026](../adr/0026-county-onboarding.md)). Okeechobee is built. Lake isn't yet.
- Tools that retake the README's pictures, film the app at a steady 30 pictures a second, and time it ([tools](../../tools)).

### Changed and fixed
- The scattering formula had the Earth's curve backwards for light leaving a lamp. Sites move by 0.03 mag at most ([ADR 0025](../adr/0025-earth-curve.md)).
- Ballfields outside the eight counties no longer burn all night, which had made Lake City and Live Oak about half a magnitude too bright, and the
  observatory score now counts cloudier coastal nights. The first observatory site changes ([ADR 0029](../adr/0029-outside-ballfields-coast-resampling.md)).
- The night-sky view shows the real stars, planets and Milky Way instead of random stars ([ADR 0024](../adr/0024-real-stars-and-planets.md)).
- The Change map no longer saturates at 0.3 mag, map layers are smooth instead of blocky, and the slider redraws faster: its longest
  pause went from 61 to 35 ms, and drawing from 53 to 60 frames a second, on the development computer. Loading takes about as long as before.
- Stargaze covers all land. It had been missing the cells ruled out for an observatory ([ADR 0019](../adr/0019-stargaze-covers-all-land.md)).
- Sports lights have their own layers inside the overlay rings, so they no longer pull other lights toward the ballfields.
- Keyboard, screen-reader and phone fixes. Not tested with a real screen reader or phone ([audit](../accessibility.md)).
- The app says that the "Groveland-style" preset is a simplified example. Groveland's own rules differ on hours, color and amount.
- Map labels now agree with the colors under them: they count growth when it is on, follow the chosen output band, and show today's sky on the Observatory and Stargaze tabs.
- A layer that fails to load says so and offers to try again, instead of "Loading" for good.
- The map files are 12% smaller (7.9 to 6.9 MB) and hold exactly the same values. The evening map adds 0.2 MB.
- Changes to the Public Art Policy Simulator are in its [README](../../publicart/README.md) and [ADRs](../../publicart/docs/adr/).
- In the evening view the map used a coarse correction for ballfields and could be 0.26 mag off the panels beside one (Newberry). It now has its own map, and both agree.
- A satellite, star or forecast download that fails can be tried again, and choosing simulated weather no longer waits for a forecast that never answers.
- Saved scenarios count growth as soon as it has loaded, show what dimming alone saves, and survive a damaged entry or a browser that refuses to store them.
- The PDF brief describes the settings in plain words and lists its legal points as questions for counsel. It had stated them as settled.
- The homepage's Dark Sky and Public Art clips and pictures show the current apps.
- A link made with older data says so when it opens. Before, the numbers changed without a word.

## 2.0 as public today: September 26 to October 26, 2026
- **Sep 26:** first public v2: static app, offline pipeline, data package. Stargaze mode, 3D view, sky view.
- **Sep 27 to Oct 7:** WildSight and the Public Art Policy Simulator, on the same code base. A homepage for all three.
- **Oct 19:** real satellite data (NASA Black Marble, 2012–2024), a growth back-test against "no change", a new test for sudden changes, the AI tab. The
  County's +19% is no longer quoted as county growth ([ADR 0013](../adr/0013-alachua-trend-figure.md)).
- **Oct 20:** observatory siting leaves out water, wetland, flood-prone land and places over 90 minutes from campus ([ADR 0014](../adr/0014-siting-water-wetland-exclusion.md)).
- **Oct 21 to 26:** the UF AI Days poster and talk. Light domes come from mapped light ([ADR 0015](../adr/0015-light-domes-from-mapped-light.md)).

## Since v1 (October 1, 2025)
v1 is archived at [10.5281/zenodo.17252185](https://doi.org/10.5281/zenodo.17252185). That DOI is for v1 only.

- A physical model of scattered light replaces v1's fixed multipliers.
- Eight counties are modeled, and 11 for siting. v1's title names Alachua County only.
- Satellite data goes through a repeatable pipeline. The original code behind the 2012–2024 image comparison is lost ([ADR 0013](../adr/0013-alachua-trend-figure.md)).
- Results are checked against public readings, and the misses are published.
- v1 and v2 numbers can't be compared with each other.
