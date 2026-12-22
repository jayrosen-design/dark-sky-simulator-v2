# ADR 0023: The growth forecast stays as it is, and its score should match what the app maps

Status: proposed, not reviewed · 2026-12-22 (JAY-37)

## Context
The 2034 layer rests on a LightGBM model that tied "no change" in its one back-test: 21.2% median error each, 2018 to 2024
([ADR 0011](0011-viirs-first-run.md)). One test can't show whether the model is useless or that period was unusual, and nobody had tried
simpler methods beside each cell's own trend.

## Decision
- **Keep the forecast.** In 16 tests with different start and end years, no simple method (one regional trend, each cell's own trend, that
  trend shrunk toward the region, a three-year average) beats both "no change" and the model. The best of them beats no change in 10 of 16
  tests, by 0.4 points at most on average, and the app's mapped forecast in none.
- **Score what is mapped.** The app limits growth to between −1% and +6% a year, but the published error is for unlimited rates. It also
  leaves out cells that had gone dark by 2024, which can't be known in advance. Corrected, the back-test reads 21.1% against 21.7%. The
  2034 values don't change. `ml/growth.py` now does this.
- **Keep saying that total light is not predicted.** The model is closer than no change on total light in only 9 of 16 tests, and has no
  advantage on cells over 10 nW, which hold 75% of the light and so drive sky glow.
- **Fetch 2025, never 2026.** NASA lists all 365 days of 2025 in the same version as the cached series. The satellite's data stopped on
  2026-11-02, so 2026 can't be completed. Fetching needs the owner's Earth Engine sign-in.

Method, tables and commands: [`analysis/growth_benchmark/`](../../analysis/growth_benchmark/README.md).

## Consequences
- The forecast is fit for **ranking places** (rank correlation 0.32 on average, 0.26 for places it was not fitted on). It is not fit for
  stating how bright a place will be in 2034.
- Light rose in all 16 tests, so none shows how the forecast behaves if light falls.
- Ten years ahead can't be tested with this satellite's record. A longer one means joining NOAA-20 data from 2018 on, which needs its own check.
- These are satellite radiance results. They say nothing about how well the sky model turns light into sky brightness.
