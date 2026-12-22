# Starting a new county

One command turns a Florida county's FIPS code into a draft data package and a preview page. It is a first look, not a finished
county. **Nothing it makes enters the app.** Why it works this way: [ADR 0026](adr/0026-county-onboarding.md).

```bash
.venv/Scripts/python -m pipeline.onboard 12069
```

You get two files:

| File | What it is |
| --- | --- |
| `onboarding/<fips>/manifest.yaml` | The data package, in the same form as `counties/`. You can edit it. In git |
| `data_raw/onboarding/<fips>/report.html` | A sky map, and what was measured, modeled and missing. Open it in a browser. Not in git |

**Read this before quoting a number.** The brightness scale was fitted to ten sites in Alachua and Levy. It has not been tested in any
other county. Every result is an uncalibrated planning projection. The preview and the manifest both say so.

## The steps

1. **Run the command.** It asks the Census (TIGERweb) and OpenStreetMap (Overpass) for the county, one request at a time, and keeps
   the answers in `data_raw/onboarding/<fips>/`. A second run asks for nothing.
2. **Check the homes.** Near the end of the manifest, `census_2020` and `on_the_map_grid` should agree within about 3%. A larger gap means
   some data did not arrive.
3. **Look for a streetlight layer.** Try the county's and cities' open-data sites, then ask the utilities. Without one, the
   count is a rough estimate (see below). With one, see [Using a streetlight layer](#using-a-streetlight-layer).
4. **Add the satellite data.** This needs your own Google Earth Engine sign-in:
   ```bash
   .venv/Scripts/earthengine authenticate
   .venv/Scripts/python -m pipeline.onboard 12069 --viirs --ee-project <your project>
   ```
   It fetches 13 years on two grids. For the app's own grids that took about 11 minutes. Until then, Census homes decide where private light sits.
5. **Edit the manifest.** Work above the line that says so. Add who owns the lights, lamp types from a utility, the lighting rules, and
   places to report on. A place needs a published position:
   ```yaml
   sites:
     - {id: SITE-1, name: Name of the place, lat: 00.0000, lon: -00.0000, position: "who published this point"}
   ```
   Run the command again to rebuild the preview. It keeps your edits and comments, and rewrites only what is below the line. To start
   over, move the manifest away.
6. **Have someone who knows the county read the preview.** Ask about the light counts first.

## Using a streetlight layer

```bash
.venv/Scripts/python -m pipeline.onboard 12069 --lights data_private/lights/lake.geojson
```

- **GeoJSON points**, in longitude and latitude. Each point is one light. Points within 5 m of each other count once. Lamp types in the
  file are not read.
- **CSV**, in the [lighting-data-request form](../web/public/dark-sky/levy-lighting-data-request.csv). This is for counts by town, without
  positions. The lights are spread along the roads of the town each row names.
- **A partial list does not replace the estimate.** Each town, and the area outside towns, is judged alone. A list counts there only if it has at
  least half as many lights as the estimate. Half is my judgment, not a measured threshold. The preview shows both numbers for each area.
- Keep owners' files in `data_private/`, which git ignores. The points are copied to `data_raw/`, also ignored. The manifest keeps only counts, town names and the file's name.

## How good is the estimate without a layer?

Run it on a county the app already has: `python -m pipeline.onboard 12075`. This needs the app's own cache (`pipeline.ingest_all`). For Levy, against the shipped map:

| | Public lights | Sky, middle cell | Sky, middle 90% of cells |
| --- | --- | --- | --- |
| Shipped | 3,135 | – | – |
| Shared rates, homes place the light (what a new county gets) | 3,135 | 0.02 mag brighter | 0.12 brighter to 0.01 darker |
| Shared rates, satellite places the light | 3,135 | no change | 0.02 brighter to 0.03 darker |
| Alachua's rate only, homes place the light | 7,343 | 0.04 mag brighter | 0.27 brighter to no change |

- **The matching count proves nothing.** The rates were solved from the Alachua and Levy totals, so they return Levy's total by design.
- **The last row is the fair test.** With Levy left out, the count is 2.3 times too high. Treat a fallback count as right within a factor of two or three, at best.
- Levy's 3,135 is itself [a desk estimate](levy/README.md), not a count. No fallback number has been checked against a real count.
- The sky moves less than the count, because private light and light from other counties make up most of it. Single towns can be further off:
  Bronson reads 0.54 mag darker than in the app when homes place the light, and 0.04 when the satellite does. Chiefland goes the other way: 0.01 and 0.23 darker.

"Urban" here means a Census block group that is urban throughout. Mixed ones get the lower rate. In Lake County they hold 53% of the
homes, so the count there could well be low.

## How long it takes

The command itself takes a few minutes when both sites answer. On 2026-12-22 OpenStreetMap's server was failing on and off, and
Okeechobee took five tries over an hour. Lake was still not built after seven. The steps that need people (finding a layer, waiting for a utility, a local reader) have not been timed, so
**the target of ten working days per county is not proven yet.**

## When it stops

- **"refused or failed"**: a site said no, or was down. The command tries once and does not switch to another server. What arrived is kept. Wait at
  least ten minutes, then run the same command.
- **"may hold edits"**: a manifest exists, so a new light layer would overwrite it. Move the manifest away first.
- **"already in the app"**: the six neighbor counties use these same rates, so there is nothing to compare.
