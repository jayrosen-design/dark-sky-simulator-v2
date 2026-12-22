# Data gaps: what is missing, how much it matters, and who can fix it (JAY-185)

Checked December 22, 2026. **Nothing here has been sent or run.** The requests are drafts for Jay. Emails to Florida agencies are public records.

## How much each gap matters
To test each gap I scaled the uncertain number, refitted the model's one free factor to the ten reference values, and read the result. "Shift" is the
largest change in today's sky at any of the ten sites, in mag/arcsec². For scale, the model misses those ten values by 0.38 on average (RMS). The last
column is the light removed over Paynes Prairie by the app's ordinance in both counties: 52.1% when I ran this, or 30.3% with public lights only
([ADR 0029](adr/0029-outside-ballfields-coast-resampling.md) has since made them 52.3% and 30.4%).

| Gap | Test | Shift | Ordinance at Paynes Prairie |
| --- | --- | --- | --- |
| FDOT road lights in Alachua (1,500 assumed) | half, double | 0.01 | 51.9–52.3% |
| Public lights in the six neighbor counties | half, double | 0.01 | 51.6–52.2% |
| Home and business lights | three quarters, 2.2 times | 0.06–0.15 | 52.0–52.3%. **Public only: 33.7% down to 20.4%** |
| GRU street lights (30,000 assumed) | 25% fewer, 25% more | 0.07–0.09 | 52.0–52.2%. Public only: 28.0–32.2% |
| Duke and Clay lights in Alachua (9,000 assumed) | half, double | 0.12–0.19 | 50.8–54.1% |
| Levy public lights | half, double | **0.18–0.26** | 50.8–52.7% |

**What this says:** the flags in the app point at the small gaps. The large ones are Levy's lights, private lights, and the utilities' real counts. This is a rough
test: it keeps lights in the same places, and the ten reference values have no published source ([ADR 0017](adr/0017-reference-site-positions.md)).

## The flags in `engine.json`
### `fdot_rci341`: "layer_not_published"
- **State:** confirmed for this district. Of 30 roadway layers on FDOT's map server, none is about lighting. FDOT does publish a lighting layer, but it
  covers District 5 only (README, "Data reality check"). Alachua and Levy are in District 2.
- **Can it be fixed?** Partly. FDOT's [handbook](https://ftp.fdot.gov/public/file/JmQAVSsCBk6ZzndivCTnzg/FDOT_RCI_Handbook_F341.pdf) says each District
  Office of Maintenance keeps Feature 341. It holds counts by road section and pole type for lights FDOT owns or maintains. It has **no lamp type, color, watts or date**.
- **Who:** FDOT District 2, through the public records link on FDOT's Customer Service Portal.
- **Request:**
  > Please send the Roadway Characteristics Inventory records for Feature 341 (highway lighting) for Alachua and Levy counties: roadway ID, begin and
  > end mileposts, LOCOWNER, and all luminaire and pole counts, as a spreadsheet. If you keep lamp type, wattage, color temperature or installation date
  > in another system, please include those or tell me who has them.
- **Retry the map server:** `.venv/Scripts/python -c "from ingest import inventory as i; print(i.fdot_lighting_district2(refresh=True)['status'])"`

### `cityworks`: not loaded, timed out
- **State:** the County's server didn't answer in three tries of 120 seconds. The address ends in "for_test_site", so it may be a test copy.
- **Effect:** unknown. The model has no separate group for lights the County itself owns, so this gap is missing lights, not a wrong count.
- **Who:** Alachua County GIS, GIS@alachuacounty.us or 352-374-5249 (from search results for the [County's page](https://growth-management.alachuacounty.us/gis); confirm before writing).
- **Request:**
  > Does the County keep a list of the outdoor lights it owns or maintains? I tried the map service CityWorks/AlachuaCountyAssets_for_test_site, layer 0,
  > and it timed out. Is it meant for public use? If not, could you export location, fixture type, wattage, color temperature, pole height and
  > installation date, or tell me who keeps them?
- **Retry:** `.venv/Scripts/python -c "from ingest import inventory as i; print(i.cityworks_alachua(refresh=True)['error'])"`

**Both flags mislead a little.** The build reads these two sources only to set the flag. If either loaded tomorrow, the flag would turn green and no
result would change. Using the data needs new code in `pipeline/build.py`. A plain `ingest_all` also reuses the saved failure, which is why the
commands above say `refresh=True`.

### `viirs`: loaded, with an old note
The satellite data is in. The note beside it said credentials were needed; since December 22, 2026 it appears only when the data is missing.

### `calibration`: no stations
Correct today, but the zero is typed into the code, so it won't change when readings arrive. The path is in [docs/observing](observing/README.md) (JAY-177).
Only this gap decides whether the word "uncalibrated" can come off.

## Gaps without a flag
| Gap | What the model does now | Can it be fixed? | By whom |
| --- | --- | --- | --- |
| **Census key** | 1.379 outdoor lights per home everywhere, a blend of 3 per house and 0.5 per other home | Yes, and **a key is probably not needed**: see below | Jay or a developer |
| **Utility counts** | GRU 30,000, Duke 4,000, Clay 5,000, Newberry 1,000, City of Alachua 1,750 | Only with their records | Each owner (JAY-181) |
| **Levy lights** | 285 plus 2,850, estimated from population. Owners split in equal thirds, which affects money only | Yes, by asking | [Levy County and its utilities](levy/README.md) (JAY-28) |
| **Neighbor inventories** (Marion, Gilchrist, Putnam, Clay, Bradford, Union) | 0.464 lights per urban home, 0.148 per rural home | None is public. Not worth asking now: the test above moved nothing by more than 0.01 | Each county and utility |
| **Surveyed Gainesville lights** | 267 lights, all assumed 4000 K | Yes | City of Gainesville Public Works |
| **Ten reference magnitudes** | The model is fitted to them, and no source was found | Only by whoever chose them, or by new readings | Jay |
| **Satellite year 2025** | The light map stops at 2024 | Yes, commands are ready | Jay's Earth Engine sign-in ([steps](../analysis/growth_benchmark/README.md)) |
| **Electricity rates** | GRU at $0.09 per kWh is an assumption | Yes | GRU's lighting tariff |

### Census: try it without a key
The key was for table B25024, homes by building type. The project already reads another Census table through Census Reporter, which needs no key. I
haven't tested this table there. To try it for Alachua County:

```bash
.venv/Scripts/python -c "from ingest.common import http; d=http('GET','https://api.censusreporter.org/1.0/data/show/latest',params={'table_ids':'B25024','geo_ids':'05000US12001'}); print(d['release']['name'], d['data']['05000US12001']['B25024']['estimate'])"
```

If that fails, the Census Bureau has a [sign-up form](https://api.census.gov/data/key_signup.html) for keys. Keep a key out of the repository. Either way the pipeline
needs a change to use the split, and it only fixes *where* houses are. The 3 and 0.5 lights per home are assumptions too, and matter more.

### One request for any light owner
Send it with [the blank spreadsheet](../web/public/dark-sky/levy-lighting-data-request.csv), which works for any county:

> Could you share a list, or just totals, of the outdoor lights you own or bill for? For each group of lights: how many, lamp type, watts, color
> temperature, shielding, the monthly charge, and above all the year they were last changed. "Unknown" is a fine answer. Please say what may be
> published. Totals by town are enough if locations can't be shared.

Save what comes back in `data_private/`, which git ignores, and check it with `.venv/Scripts/python -m ingest.light_inventory data_private/<file>.csv`.
That reports on the list. It doesn't change the model yet (JAY-182).

## Order I'd suggest
1. Utility and Levy counts: the largest effect, and only their owners can supply them.
2. The 2025 satellite year and the Census test: both can be done from this computer.
3. The FDOT request: easy to send, small effect.
4. Cityworks: one email, to learn whether the County's own lights are missing.
