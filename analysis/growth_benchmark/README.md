# Does anything simple beat the app's growth forecast?

A benchmark (JAY-37). The app does not use it, and nobody has reviewed it yet. Everything here is **satellite radiance**, the light a
satellite sees leaving the ground. It is not modeled sky brightness, and every forecast is a planning projection.

**Short answer: no.** No simple method beats both "no change" and the app's model. The forecast has modest skill at ranking places and
at dim cells. It has none for the bright cells that hold three quarters of the light.

## Is there newer data?
Checked 2026-12-22. The cached 2012–2024 series is VNP46A2 collection 2 (`NASA/VIIRS/002/VNP46A2`), and so is everything below.

| Year | State | Source |
| --- | --- | --- |
| 2025 | **Complete:** all 365 days are listed (2024 has 347 of 366). Same version: file names end in `.002` | [NASA archive, 2025](https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/5200/VNP46A2/2025/) |
| 2026 | **Never will be:** NOAA's November 2 notice says the end of data distribution "took effect today at 15:40 UTC" | [NOAA notice](https://www.nesdis.noaa.gov/news/update-4-cessation-of-suomi-national-polar-orbiting-partnership-s-npp-data-users-november-02-2026-1540-utc-and-decommissioning-issued-november-2-2026-1800-utc) |

- Google's catalog says "Dataset Availability 2012-01-19T00:00:00Z–2026-11-02T00:00:00Z"
  ([page](https://developers.google.com/earth-engine/datasets/catalog/NASA_VIIRS_002_VNP46A2)).
- So 2025 is the last full year this series can have. The sister product from NOAA-20,
  [VJ146A2](https://developers.google.com/earth-engine/datasets/catalog/NASA_VIIRS_002_VJ146A2), runs from 2018 to now. It is a
  different instrument and must be compared over 2018–2025 before the two are joined.

**To fetch 2025** (needs the owner's Earth Engine sign-in, not run here). It adds two files to `data_raw/` and leaves 2012–2024 alone:

```bash
earthengine authenticate
.venv/Scripts/python -c "from ingest import viirs_gee; from pipeline.build import make_grids; from pipeline.config import load_region; a15, _, rg, _ = make_grids(load_region()); [viirs_gee.annual_medians(g, [2025], project='YOUR_PROJECT_ID') for g in (a15, rg)]"
.venv/Scripts/python -m analysis.growth_benchmark.check_year 2025
```

- **Check:** the last command compares 2025 with earlier years and marks anything `OUTSIDE` their range. Explain each mark before using the year.
- **Never ask for 2026.** The code would return a January–October median and save it as if it were a whole year.
- **Don't add `--refresh`** to the usual ingest command: it would overwrite the original series.
- The app ignores 2025 until `YEARS` in `pipeline/viirs_mode.py` includes it. Do that on a branch, set `LAST = 2025` in
  [benchmark.py](benchmark.py) and run it again: that adds a second 6-year test and one more at each shorter length.

## How the test works
- **16 tests:** a forecast is made in each possible start year from 2015 to 2021 and scored 3, 4, 5 or 6 years later. The app's own test
  (2018 to 2024) is one of them.
- **Nothing from the future:** each method is handed only the years up to its start year. Cells are chosen by their light then, too.
- **Separate places:** in the "blocked" rows and the regional averages, cells are scored by a fit that left out their 14 km block and the
  3 km around it.
- **The rule was set first:** beat both rivals in at least 12 of 16 tests, including the 6-year one, with an interval that excludes zero.

## Result
The published figures reproduce exactly: 21.2% for the model, 21.2% for no change, correlation 0.35.

Median error by years ahead, all lit cells:

| Method | 3 | 4 | 5 | 6 | Beats no change | Rank correlation (range) | Error in total light |
| --- | --- | --- | --- | --- | --- | --- | --- |
| No change | 12.6% | 15.7% | 18.9% | 21.7% | – | – | 10.0% |
| One regional trend | 12.4% | 15.3% | 18.8% | 21.6% | 10 of 16 | – | 10.3% |
| Each cell's own trend | 14.4% | 17.6% | 21.8% | 25.3% | 1 of 16 | 0.17 (0.02 to 0.24) | 6.2% |
| Own trend, shrunk toward the region | 12.4% | 15.3% | 18.8% | 21.6% | 10 of 16 | 0.12 (0.01 to 0.23) | 10.3% |
| Average of the last three years | 14.2% | 17.3% | 20.6% | 23.1% | 0 of 16 | −0.12 (−0.27 to 0.02) | 11.1% |
| LightGBM, as published | 11.6% | 13.7% | 17.5% | 21.9% | 11 of 16 | 0.32 (0.14 to 0.40) | 10.7% |
| LightGBM, as published, blocked | 12.1% | 14.3% | 18.2% | 22.4% | 11 of 16 | 0.27 (0.12 to 0.33) | 11.3% |
| **LightGBM, as the app maps it** | 11.1% | 13.5% | 17.2% | 21.1% | 15 of 16 | 0.32 (0.11 to 0.40) | 9.2% |
| LightGBM, as the app maps it, blocked | 11.4% | 13.9% | 17.5% | 21.2% | 15 of 16 | 0.26 (0.08 to 0.33) | 9.6% |

- **The app maps limited rates but publishes the score of unlimited ones.** It holds growth between −1% and +6% a year. Scored that way
  it beats no change by 1.5 points at 3 years (95% interval 1.1 to 1.8) and 0.6 at 6 (0.2 to 1.0). With separate places, the 6-year gain
  is 0.5 (0.0 to 1.0), so it isn't certain.
- **A cell's own past says little about its future.** The share of its trend worth keeping came out between 0 and 0.12.
- **Own trends get closest on total light, probably by luck.** They forecast more light than the other methods, and light rose in every
  test. At 6 years they overshoot by 29%.

By brightness at the start, averaged over the 16 tests:

| Cells | No change | Shrunk trend | LightGBM as mapped | Its rank correlation |
| --- | --- | --- | --- | --- |
| 0.5–2 nW | 18.4% | 18.1% | 15.6% | 0.35 |
| 2–10 nW | 14.2% | 14.0% | 12.9% | 0.28 |
| Over 10 nW (21% of lit cells, 75% of the light) | 10.6% | 10.5% | 10.6% | 0.14 |

At 6 years the model is worse than no change on the bright cells: 16.8% against 14.4%.

## Limits
- **Light rose in all 16 tests.** The −1% floor helps when light rises and would hurt if it fell. No falling period was tested.
- **The tests overlap.** Most of the gain comes from forecasts made in 2018 or later, which all end in the 2021–2024 rise. Forecasts made
  in 2015–2017 gain at most 0.7 points. The intervals cover which places were sampled, not which years.
- **Ten years ahead is untested.** The longest test is 6 years, with one start year. A 10-year fit scored 10 years later needs 20 years
  of data, and this series stops at 14.
- **The model gets some hindsight:** housing counts, city limits, roads and conservation land are today's, even for a 2015 forecast.
  Leaving out housing changed its errors by 0.2 points at most.
- The "as the app maps it" rows were added after the first run. The limits are older than the satellite data, so they weren't tuned on it.

## Run it
```bash
.venv/Scripts/python -m analysis.growth_benchmark.benchmark        # about four minutes, writes results.json
.venv/Scripts/python -m pytest tests/test_growth_benchmark.py
```
