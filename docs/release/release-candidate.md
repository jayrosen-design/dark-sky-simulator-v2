# Release candidate: Dark Sky Simulator 2.0.0

**Draft, December 22, 2026. Nothing has been published, tagged or uploaded.** Jay decides whether and when. Steps are in the
[Zenodo checklist](zenodo-checklist.md); changes are in the [changelog](CHANGELOG.md).

**Not ready yet.** These have to be settled first:

- [ ] **No license.** The repository has no LICENSE file, so others probably have no clear permission to reuse it. v1 is CC BY 4.0, which is meant for documents. Code usually gets a software license.

## Known limitations
- Not calibrated. No field reading has been taken. No site has a margin of error.
- The model is a median 0.30 mag darker than 34 public meter readings, 0.44 with one vote per place.
- The brightness scale rests on ten reference values with no published source found. Three positions still need Jay's confirmation ([ADR 0017](../adr/0017-reference-site-positions.md)).
- Light counts are estimates. No utility has given an inventory.
- Light is scattered once.
- The growth forecast is barely better than "no change", and no better on total light. It has some skill at ranking places.
- The test for sudden changes misses most retrofits.
- The siting shortlist depends on chosen weights, and how to score easements is undecided.
- Accessibility was checked with tools, not with a real screen reader or phone.

## Tests, December 22, 2026
| Check | Result |
| --- | --- |
| Python tests, 8:05 am | 210 passed, 1 skipped (the Lake County draft, which isn't built) |
| Browser tests, 5:39 am | 236 passed |
| Data package against the baseline, 5:30 am | Rebuilt from saved inputs: 18 files reproduced. "The shipped package matches the baseline." |
| Production build, 5:39 am | Succeeds |
| Deployed site in a clean browser, with the street map blocked | **Not done** (step 7 of the checklist) |

Run everything again on the commit you release.

## How to check the files
```bash
.venv/Scripts/python -m pipeline.baseline --check    # compares every file in the data package with its saved checksum
.venv/Scripts/python -m pipeline.baseline            # rebuilds with the network blocked and compares, about one minute
cd web && npx vitest run src/test/baseline.test.ts   # does the app still give the saved scenario?
```
The checksums (SHA-256) are in [docs/baseline/manifest.json](../baseline/manifest.json). To check one file by hand, compare it with the output of
`sha256sum <file>`. `engine.json` is the exception: its checksum leaves out the build date. The rebuild needs the raw inputs, which aren't in the release.

## What to leave out, and why
| Left out | Why |
| --- | --- |
| `data_raw/` | Large copies of other people's data. Not in git. The manifest lists each file, its source and its checksum |
| `data_private/` | Sky-meter readings that may show where someone observes. Not in git |
| Slide images behind the County's +19% | They are Google Maps pictures. Not in git |
| `docs/ai-days-2026/` | The deck and poster hold other people's photographs (including The Gainesville Sun) and the UF AI Days logo. They also quote numbers that have since changed. The poster's abstract calls the 19% "countywide", which [ADR 0013](../adr/0013-alachua-trend-figure.md) corrects |
| `docs/screenshots/`, `docs/levy/levy-sky-today.jpg`, `web/public/home/` | Pictures and clips of the app over an OpenStreetMap-based map. They can probably be shared with credit, but the pictures go out of date. Leaving them out breaks pictures in the README, the Levy brief and the homepage |
| `publicart/docs/january-2027/` | Briefs and talks for named organizations |
| `docs/uf/`, `docs/levy/email-draft.md` | Unsent drafts to named offices. The methods report uses `docs/uf/residuals.svg`, so keep that file |

**Look at before release:**
- `web/public/public-art/models/` holds 3D models that look like named artworks. Check who holds the rights.
- The package has OpenStreetMap data, which has its own license (ODbL) and needs credit. That license may also cover some of the derived files. Ask someone who knows.
- WildSight's crash data states no license, according to its [README](../../wildsight/README.md).

Most of these are already in the public repository. Leaving them out of an archive doesn't remove them from GitHub.

## What an old scenario link does
A link holds the settings, not the data. New links also carry the data's build date. If a link has no date, or another date, one line under
the header says so:

> This link was made with the 2026-10-20 data. The app now uses the 2026-12-22 data, so the numbers may differ from the ones you saw.

**Tabs left open across the update** can draw a wrong map: the map files keep their names but are packed differently. Reload any open tab after publishing.

One limit: the date changes with every rebuild on a new day, even when no number does, which is why it says "may differ". The Public Art app
does the same. A damaged link opens the usual settings and says so.
