# Can monthly satellite data see a lighting retrofit?

A separate experiment (JAY-39). The app does not use it, and nobody has reviewed it yet. **Every detection rate here comes from
simulated series**, not from observed changes: no utility work orders are on file, so there is no real retrofit to test against.

## Why
The app's yearly test finds only about 6% of simulated 30% drops at the typical noise level, so it misses most retrofits
([ADR 0012](../../docs/adr/0012-step-test-and-ai-tab.md)). A utility partner needs to know what the satellite could confirm before
paying for a pilot.

## What the noise looks like (measured, yearly data 2012–2024)
- A lit cell scatters 9.7% around its own trend from year to year (middle half 6.9–14.8%).
- Part of that returns the next year: correlation +0.26, where independent years would give −0.16. So noise can look like a step. It
  also means the yearly test raises more false alarms than was thought: about 370 of its 1,493 flags could be chance, not 29. The app now says this.
- Whole towns are steadier than single cells: Newberry 2.4%, Archer 3.3%, Williston 5.6%, Chiefland 7.3%, Cedar Key 10.8%, Bronson 11.8%.

## What monthly data could add (simulated)
Drop of 30% in July 2019, one cell, typical noise:

| Test | False alarms | Finds a 30% drop | Smallest drop found 8 times in 10 |
| --- | --- | --- | --- |
| The app's yearly test | 0.6% (drops only; set for 0.1%) | 3% | none, up to 65% |
| Yearly test with its cutoff corrected to 0.1% | 0.1% | 0.4% | none, up to 65% |
| Monthly test, date unknown | 0.1% | 23% | 41% |
| Monthly test, date known to within three months | 1% | 72% | 34% |

Knowing the date helps more than anything else, and that needs only a work order. For a whole town with a known date, the smallest drop
found 8 times in 10 is about 28% in Chiefland and Williston, 27% in Archer and Newberry, 37% in Cedar Key and 39% in Bronson.

**These are drops in all the light the satellite sees, not in street-light output.** If street lights made a third of a town's light
and a retrofit halved what they send up, the town would drop 17%, which even the best test here would usually miss.

## What could change these numbers
| If | Then the monthly test finds a 30% drop (date unknown / known) |
| --- | --- |
| Month-to-month scatter is 5%, not the assumed 10% | 58% / 86% |
| It is 15% | 16% / 65% |
| Twice as many months are missing | 16% / 42%, with 43% of dates "unknown" |
| The cell is one of the noisiest quarter | 17% / 57%, with 12 times the intended false alarms (date unknown) |
| Data ends 12 months after the drop | 29% / always "unknown" |

The cutoffs must be set again once the real month-to-month scatter is known. If they were set for 10% and the truth were 5%, false
alarms would be 3%, not 0.1%.

## What the test says
`verdict()` in [detect.py](detect.py) answers one of three things: **drop** (with a month and a range), **no drop found** (never
"nothing changed"), or **unknown**, when there are fewer than 8 clear months in the 12 on either side or the timing can't be pinned to
two years. It never says why light dropped. LED conversions add a catch: the satellite can't see blue light, so a change to whiter
lamps looks like a bigger drop from space than it is on the ground.

## Missing inputs
1. **A documented retrofit:** location, light count, old and new lamps, and start and finish dates. From Duke Energy, Clay Electric,
   CFEC, a city or FDOT; the [data request](../../web/public/dark-sky/levy-lighting-data-request.csv) covers the lights, not the dates.
2. **A matched control:** a similar place whose lights did not change then.
3. **Monthly radiance.** [fetch_monthly.py](fetch_monthly.py) makes monthly medians from the same nightly product (VNP46A2) and quality
   filter as the yearly data, so only the time step differs. It needs an Earth Engine sign-in and has **not been run**.
4. **NASA's own monthly product, VNP46A3.** I found it on NASA's servers but not in the Earth Engine catalog, so it would be a separate download.

## Assumptions
- Month-to-month scatter of 10%, plus the slow part fitted to the yearly data, gives 17% a month. Coesfeld and others (2018,
  [doi:10.3390/rs10121964](https://doi.org/10.3390/rs10121964)) report about 15–20% for large light sources in NOAA's monthly
  composites. I read that figure in a search result, not in the paper itself.
- Missing months: 8% in the dry season and 20% in June to September. A guess.
- Town noise is assumed to shrink by month as much as it does by year.
- The slow part of the noise includes real gradual change, so it is probably overstated.

## Run it
```bash
.venv/Scripts/python -m analysis.monthly_change.benchmark          # about a minute, writes results.json
.venv/Scripts/python -m pytest tests/test_monthly_change.py
.venv/Scripts/python -m analysis.monthly_change.fetch_monthly YOUR_PROJECT_ID   # after `earthengine authenticate`
```
