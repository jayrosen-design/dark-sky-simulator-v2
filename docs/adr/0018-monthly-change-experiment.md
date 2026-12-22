# ADR 0018: A monthly test for lighting drops, kept as an experiment, and a corrected false-alarm count

Status: experiment, not reviewed · 2026-12-21 (JAY-39)

## Context
The yearly step test ([ADR 0012](0012-step-test-and-ai-tab.md)) misses most retrofits. Before a Levy utility measures one, it should
know what size of drop the satellite can confirm. No utility work orders are on file, so no real retrofit can be tested.

## Decision
- Build a **labeled synthetic benchmark** in [`analysis/monthly_change/`](../../analysis/monthly_change/README.md): noise fitted to the
  2012–2024 yearly data, simulated months, gaps and drops.
- Test each cell for a **drop only**, with trend and seasonal cycle fitted alongside, and with noise that carries over from month to
  month. The cutoff comes from 200,000 simulated series, as in ADR 0012.
- Answer **unknown** when there are too few clear months around the date or the timing can't be pinned down. Never name a cause.
- Keep it out of the app until real monthly data has been fetched, the cutoffs set again and someone independent has reviewed it.
- **Correct the yearly test's chance count in the app.** Its cutoff assumes that each year's noise is independent. The data shows
  carry-over (+0.26 against −0.16), and simulating that gives about 370 chance flags instead of 29 among the 1,493. The pipeline now
  measures this on every build (`expected_false_with_memory`). The flags themselves are unchanged.

## Result (simulated)
At typical noise the yearly test finds 3% of 30% drops; the monthly test finds 23% with the date unknown (0.1% false alarms) and 72%
with the date known to three months (1% false alarms). These depend on an assumed 10% month-to-month scatter: at 5% they are 58% and
86%, at 15% they are 16% and 65%.

The "about 6%" in ADR 0012 is for independent noise and a drop that starts in January. On the real yearly values, with a 30% drop
multiplied into cells that aren't flagged, the yearly test finds 17%, because many cells are quieter than the typical one.

## Alternatives not taken
- **Raising the yearly cutoff** so that only 1 in 1,000 is chance: it would find 0.4% of 30% drops, so it would be of no use.
- **NASA's monthly product (VNP46A3)**: not found in the Earth Engine catalog. Monthly medians of the nightly product already in use
  change only the time step, which makes the comparison with the yearly test fair.

## Consequences
- The most useful thing to ask a utility for is **dates**: a work order triples what the monthly test finds.
- A street-light retrofit changes only part of a town's light, so many real ones will still be too small to see from orbit. Ground
  measurements ([docs/observing](../observing/README.md)) remain necessary.
