# UF AI Days 2026: Restoring the Milky Way

Poster and plenary talk for UF AI Research, Teaching, and Learning Day (Tuesday, October 27, 2026, 2:40–2:55 PM,
Reitz Union Grand Ballroom), presenting this simulator.

| File | What it is |
| --- | --- |
| `Dark Sky Simulator v2 - AI Days poster 48x36 (final for print).pdf` | The 48 × 36 in poster, print-ready (fonts embedded). |
| `Dark Sky Simulator v2 - AI Days poster 48x36 (final for print).pptx` | The poster as editable PowerPoint (needs the Aptos font). |
| `Dark Sky Simulator v2 - UF AI Days 2026.pptx` | The 15-minute talk: 22 slides with speaker notes (about 13 minutes spoken), including an introduction to light pollution, Alachua County's adoption of the dark-sky revisions to Comprehensive Plan Policy 5.3.7 (September 22, 2026), the technology stack, the goal of a digital twin of the region's illumination and darkness, and one plain-language slide on what the AI found and where the sky is heading (its clip steps the LightGBM forecast of the simulated sky from 2025 to 2034). Each slide that draws on the references cites them, with document titles, in its footer. Ten talk slides play short, silent screen recordings of the simulator that start with the slide and loop (the closing slide plays a 70-second cut); when a clip isn't playing, the slide's original screenshot shows. Hidden after the talk: references, six slides cut for time, the step-test and LightGBM slides with their formulas, and backups (the math and prepared answers), each with full notes that read every formula aloud and explain it. |
| `Dark Sky Simulator v2 - UF AI Days 2026.pdf` | The talk as a PDF, without notes; video slides show a still frame. |

Every figure is a planning estimate from this repository's model, not a measurement: skyglow values are uncalibrated
projections (see the README's deviations and `docs/adr/`). Costs come from the simulator's cost engine at each
utility's published rates; the observatory shortlist uses the siting rules in ADR 0014.

**Corrected since the talk (2026-12-21).** Four reference points in the model were in the wrong place. With them fixed, Paynes
Prairie goes from 20.72 to 21.52 mag/arcsec² under the ordinance, not 20.98 to 21.62, and Rosemary Hill is 21.63 today, not
21.69 ([ADR 0017](../adr/0017-reference-site-positions.md)). The files here are kept as presented.
