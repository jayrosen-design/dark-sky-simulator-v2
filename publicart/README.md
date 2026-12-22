# Public Art Policy Simulator

What modernizing Gainesville's Chapter 5.5 (Art in Public Places) would fund, protect and reach: the public art
collection on a 3D map lit by the Sun for any date and hour, the 1989 code against the Art in Public Places Trust's
discussion draft (Aug 31 2026), conservation, visibility, equity by distance to art, and visitor spending. A separate app
on the same mapping and backend platform as the Dark Sky Simulator and WildSight.

Live: `/public-art/` on the same deployment. **Every figure is a planning estimate**; the draft and the staff-study
items are not law, and the app draws no legal conclusions.

## What it does
- **Collection:** 171 registry entries (not the City's official inventory): 42 hand-compiled with a source link
  each, and 129 imported from the Public Art Archive (Creative West), facts only, each linked to its record. 154
  existing and 2 planned works on the map; 4 removed and 10 off-view works listed but not drawn; 1 not located.
  Works indoors, or whose setting is not yet checked, are drawn small and get no street impressions or 3D model.
  Markers by funding source; planned works (Common Light, 2027) can be shown or hidden.
- **All of Florida (Collection tab):** a statewide catalog of the 1,354 Florida works listed in the Public Art Archive
  (facts only, each linked to its record): title, artist, year, medium, work type, collection, building, city and
  county, with budgets where a commissioning body's own document states one. Search, county and collection filters,
  counts for the map view. Identification only; the models run on the Gainesville registry. ADR 0004.
- **3D:** buildings plus procedural artworks (figure, sculpture, mural, fence, mosaic wall) and simplified models of four well-known works ([ADR 0008](docs/adr/0008-gltf-models.md)) in a Three.js layer lit
  by the Sun for the chosen date and time, with ground shadows; lit works keep spotlights at night. Murals snap onto
  the nearest building wall. Choosing a work turns the camera to a side where no building hides it.
- **Place:** click the map to propose a work (type, scale, lighting, funding); a heatmap shows where a medium
  sculpture would be seen most.
- **Activity:** impressions by hour for the chosen date (drivers and passengers from traffic counts; people on foot or
  bike from the walking model), stops and dwell, moving people and vehicles (illustration), the City's counters.
- **Policy:** the Chapter 5.5 ledger on an illustrative 5-year capital program: 1% of the eligible construction
  budget, the $100,000 (1989) or $300,000 + CPI-U cap (draft, from FY2028, rounded to $5,000), the 15% conservation
  reserve on unrestricted money, restricted sub-accounts, and money retained for other sites. The Trust's six priorities
  beside the 1989 code, and one project run through both versions.
- **Streatery:** SW 1st Avenue, a pedestrian-only street since November 2026, in three matching views (street, one
  illustrative work, work plus Saturday market), with the market's crowd kept apart from the art's stops. ADR 0006.
- **Conservation:** condition of the City's works against the reserve, year by year from the year each was made. Works wear by
  material, faster in North Florida; a few rates agree with published figures and the rest are assumed
  ([evidence](docs/conservation-evidence.md)).
- **Equity:** residents within half a mile of public art, citywide, in low-income block groups and in East
  Gainesville, and a ranking of places for pooled funds.
- **Economics:** a low, base and high estimate of visitor spending from proposed works over a year of weekdays, weekends
  and event days; new county spending apart from nearby sales; lodging and the 5% tourist tax beside it, not added; AEP6
  Alachua sector figures as context. ADR 0006.
- **Funding:** arts grants and calls to artists across the US, searchable and on the map with dollar amounts:
  22,174 NEA, NEH and IMLS awards with activity in FY2021-FY2025 (USAspending.gov, at the recipient's ZIP centre;
  clusters show their dollar total), 2,558 Florida Division of Arts and Culture awards (2021-22 to 2026-27 except 2024-25, by
  county), 13 federal grants open now (Grants.gov), and 30 curated calls to artists (budget and deadline, closed ones
  hidden). Totals follow the map view; links go to each award record, listing or call. ADR 0003.
- **Buildings:** publicly owned buildings (state, county, city, school board, federal, districts): outlined in Alachua
  County with each parcel's building-area history (usable from 2017), marked in all 66 other counties from the 2025 state
  roll (22,013 buildings; the roll gives government use codes to some private parcels, so an owner's name has to read as public too).
  Shows just and building value, recorded expansions or new construction and their estimated value, the art money the
  written rules would attach (Gainesville Ch. 5.5 for City/GRU buildings; s. 255.043, F.S., for new state buildings),
  and the artworks already on each parcel. Every artwork card says who owns the land it stands on. ADR 0005.
- **County cases (examples only):** a commission's timeline under a review or a new call, and late grant payments, on dates and
  amounts the user enters. City rules are never applied to County decisions. ADR 0006 and the
  [state-law reading note](docs/state-law-reading-note.md).
- **Trust page prototype** (`/public-art/trust-demo.html`): one page for calls, meetings and rules, with made-up calls.
- **Staff study (exploratory):** a voluntary Chapter 30 incentive (options A/B/C, bonuses), GRU/enterprise
  sub-accounts with a nexus checklist, City-County shared services, the local-artist target.
- **Brief:** a PDF whose figures link back to the scenario, and a table that compares the scenarios you save (kept in your browser).
- Design record: [docs/adr/0001-public-art-policy-simulator.md](docs/adr/0001-public-art-policy-simulator.md).
- For a meeting: a [one-pager](docs/one-pager.pdf), and [scripts, briefs and saved pictures](docs/january-2027/) for the
  January 2027 talks. `docs/january-2027/print.sh` reprints the PDFs from the HTML.

## Where everything lives
```
publicart/                     this folder
  registry.yaml                hand-compiled artworks, a source per entry (edit to add works)
  registry_paa.yaml            works listed in the Public Art Archive (facts only, a record link per entry;
                               setting outdoor/indoor/unverified coded by hand; ADR 0002)
  cip.yaml                     illustrative 5-year capital program (FY2026-2030) with sources
  seed.yaml                    every assumption with its source or an "assumption" label
  ingest.py                    City of Gainesville ArcGIS layers (GCRA, zoning, counters), RTS feed URL
  build.py                     data package            (python -m publicart.build, ~15 s with a warm cache)
  grants.py                    arts funding index      (python -m publicart.grants; ~20 min cold, seconds cached)
  calls.yaml                   curated calls to artists, a source per call (edit to add calls), and link-outs
  florida.py                   Florida catalog         (python -m publicart.florida; ~1 min cold)
  florida_budgets.yaml         published amounts, a source each: 11 costs, 259 owner's valuations (Broward County)
  facilities.py                public buildings        (python -m publicart.facilities; ~1 h cold for the statewide roll)
  tests/test_build.py          inputs and data-package tests
  tests/test_grants.py         funding index: parsers, curated calls, built index
  tests/test_florida.py        Florida catalog: term cleaning, budget matching, budgets file, built catalog
  tests/test_facilities.py     public buildings: owner classes, expansion detection and the 2023 area artifact, rules
  docs/                        design records (adr/), one-pager, state-law reading note, deck notes, january-2027/ talks
web/public-art/index.html      app page (/public-art/)
web/public-art/trust-demo.html Trust page prototype (/public-art/trust-demo.html)
web/src/publicart/             app: App, MapView, map/ (Three.js layer, meshes, grant layers), engine/ (ledger,
                               conservation, impressions, equity, economics, proposals, streatery, county, exploratory,
                               grants), panels/, state,
                               funding (Funding tab store), model, test/
web/public/public-art/data/    data package (roads, cells, artworks, equity, areas, counters, transit, cpi, meta, ...)
                               and grants.json (the funding index, loaded when the Funding tab opens) and
                               florida.json (the statewide catalog, loaded when "All of Florida" is chosen) and
                               facilities.json (public buildings and land owners, loaded by the Buildings tab or overlay)
```
Shared platform used here: `web/src/shared` (map core, terrain and buildings, astronomy, UI, share URLs, PDF writer)
and `ingest/` (ArcGIS, OSM, Census and its Gazetteer, ACS via Census Reporter, BLS CPI-U, GTFS, geocoding, FDOT
traffic, USAspending.gov, Grants.gov).

## Commands
```
python -m publicart.build                     # rebuild the data package
python -m publicart.grants [--refresh]        # rebuild the funding index (--refresh refetches every source)
python -m publicart.florida [--refresh]       # rebuild the Florida catalog (--refresh refetches the archive)
python -m publicart.facilities [--refresh]    # rebuild public buildings (after florida; tags its works with land owners)
python -m pytest publicart/tests              # pipeline tests
cd web && npx vitest run src/publicart        # model tests
cd web && npm run dev                         # http://localhost:5173/public-art/
```

## Data refresh calendar
Each source is cached in `data_raw/` when first read, so a rebuild alone does not fetch anything newer. To refresh one,
run its command, then `python -m publicart.build`, the tests, and read the data diff before committing. The app shows
the build date, and the Funding tab shows when its index was pulled. Update "Last pulled" here when you refresh.

| Source | How often | Command | Last pulled |
| --- | --- | --- | --- |
| Arts grants and open federal grants | Quarterly: January, April, July, October | `python -m publicart.grants --refresh` (about 25 min) | 2026-12-21 |
| Florida state awards | With the grants. 2024-25 is still not published | add the new sheet in `grants.py`, then as above | 2026-12-21 |
| Calls to artists (`calls.yaml`) | Monthly, and before any talk. Closed calls hide themselves | edit by hand from each body's own page, then `python -m publicart.grants` | 2026-12-21 |
| Public Art Archive, Florida | Quarterly | `python -m publicart.florida --refresh`, then `python -m publicart.facilities` | 2026-10-05 |
| Gainesville registry (`registry.yaml`) | When a work is added, moved or removed | edit by hand, a source per entry | 2026-10-03 |
| CPI-U | Every January, and before quoting a future cap | `python -c "from ingest import bls; bls.cpi_u(refresh=True)"` | 2026-10-03 |
| ACS median income | Yearly, after the 5-year release (usually December or January) | `python -c "from ingest import acs; acs.median_household_income(refresh=True)"` | 2026-10-03 |
| RTS bus feed | Each service change: January, May, August | set the new file in `RTS_GTFS` (`publicart/ingest.py`); a new address is fetched by itself | Fall 2026 |
| FDOT short-term walking and biking counts (`publicart/counts.yaml`) | When FDOT adds an Alachua County site | add the report's total and days with data by hand, then rebuild | read Dec 21, 2026 |
| City bike and pedestrian counters | Yearly, when the City posts the new year | set the new layer in `LAYERS` (`publicart/ingest.py`), then `python -c "from publicart import ingest; ingest.city_layer('counters', refresh=True)"` | 2025 counts |
| State parcel roll (public buildings) | Yearly, when the new roll is posted | `python -m publicart.facilities --refresh` (1 to 2 h, one county at a time) | 2025 roll |
| Capital program (`cip.yaml`) | Yearly, after the City adopts its budget (October) | edit by hand, a source per amount | 2026-10-03 |
| State-law reading note | Before each talk, and after any ruling or County guidance | edit by hand | 2026-12-21 |

## Data sources
| Data | Use |
| --- | --- |
| Hand-compiled registry (City and County releases, news, OpenStreetMap artworks) | the collection |
| Public Art Archive, a publication of Creative West (publicartarchive.org), imported Oct 4 2026, facts only | the collection (mostly UF's Art in State Buildings works) |
| Public Art Archive, all Florida records, pulled Oct 5 2026, facts only | the Florida catalog |
| 2020 Census county polygons (TIGERweb) | the Florida catalog's counties |
| St. Petersburg council documents, Broward County's public art dashboard, two Sarasota news reports (florida_budgets.yaml) | Florida catalog: what 11 works cost, and Broward's current valuation of 259 |
| Alachua County parcel layers, tax years 2001-2024 (maps.alachuacounty.us) | Buildings: outlines, values, area history |
| FL Department of Revenue 2025 parcel roll, centres and outlines (Florida Geographic Information Office) | Buildings statewide; land owner under each catalog work |
| Section 255.043, Florida Statutes (Art in State Buildings) | Buildings: state art rule |
| City of Gainesville ArcGIS: GCRA boundary and priority areas, zoning (Jan 2025), bike/ped counters (2025) | equity overlays, zoning, walking-model calibration |
| Florida DOT Non-Motorized Traffic Monitoring Program, short-term counts 2020 to 2022 (counts.yaml) | walking-model calibration, nine more places |
| OpenStreetMap (ODbL): streets, paths, rail-trails, points of interest | streets, trails, destinations |
| FDOT annual average daily traffic | vehicle volumes on state roads (class defaults elsewhere) |
| RTS GTFS, Fall 2026 (representative weekday) | bus departures near each place |
| 2020 Census blocks and block groups; ACS 2020-2024 median household income (Census Reporter) | residents, low-income block groups |
| BLS CPI-U (CUUR0000SA0) | cap indexing |
| Americans for the Arts AEP6, Alachua County (2023) | per-visitor spending; sector context |
| Visit Gainesville; Alachua County Tax Collector | room-night rate (derived), 5% tourist tax |
| Dark Sky streetlight inventory (City of Gainesville, OSM) | night visibility of unlit works |
| USAspending.gov award search: NEA, NEH, IMLS prime grants (public domain) | Funding: federal awards |
| Grants.gov opportunity listings (public domain) | Funding: federal grants open now |
| Florida Division of Arts and Culture, awards by county (published sheets) | Funding: Florida state awards |
| Census Gazetteer 2024: ZCTA, county and place centres | Funding: award and call locations |
| Curated calls to artists (commissioning bodies' own pages; calls.yaml) | Funding: calls to artists |

## Caveats
- The Florida catalog is only as complete as the Public Art Archive, which covers some programs well and others
  barely (Miami-Dade County's program has 13 records); a cost or an owner's valuation is shown only where one was
  published, and the two are never added together.
- The registry is incomplete (most murals' current status is unchecked); 1 entry could not be located. Of the
  archive's works, 35 have no stated setting and are treated as indoor until someone checks them; the archive does
  not warrant its records. The capital program is illustrative, with estimated amounts marked.
- With the surtax treated as restricted (default), every qualifying project in the sample program is restricted, so
  the reserve gets nothing; the Policy tab has a switch for the other reading.
- The walking model is rough: trail counts are used as measured; at a place left out of the fit it is
  typically off by ×1.65 on trails (20 places, worst ×11.5) and ×2.9 on streets (4 places, worst ×5.1). On those streets it did no
  better than one flat number, so use it to compare places, not as a head count (ADR 0007).
- Most conservation rates, and the attraction, dwell and visitor-spending factors, are assumptions to replace with local data. No care record for a
  Gainesville artwork was found; [conservation-evidence.md](docs/conservation-evidence.md) gives each rate's standing.
