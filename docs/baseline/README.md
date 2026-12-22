# Dark Sky baseline

A frozen reference, so a partner can reproduce a result after the project changes (JAY-26).

| File | What it holds |
| --- | --- |
| `manifest.json` | Commit, build mode, grids, assumptions (`seed/`, `counties/`), every raw input with its fetch date and checksum, and a checksum for each file in the shipped data package |
| `levy-scenario.json` | One scenario: the Groveland-style ordinance on every fixture owner in Levy County, with and without ten years of growth, at all ten named sites. Rosemary Hill (RHO) and Chiefland (CAV) are marked as benchmarks |
| `levy-scenario-brief.pdf` | The app's PDF brief for that scenario |

**Status: draft.** The manifest names the commit it was made from. After the data, the model or its inputs change, commit, then run
`python -m pipeline.baseline` again.

## Reproduce it

```bash
.venv/Scripts/python -m pipeline.baseline --check    # does the shipped package match the manifest? (instant)
.venv/Scripts/python -m pipeline.baseline            # rebuild with the network blocked, compare, rewrite the manifest (~1 minute)
cd web && npx vitest run src/test/baseline.test.ts   # does the app still give the saved scenario numbers?
```

To see the scenario in the app, open the `link` in `levy-scenario.json`. After an intended change, refresh the saved scenario
with `WRITE_BASELINE=1 npx vitest run src/test/baseline.test.ts` and read the diff before keeping it.

## Know before you use it

- **The inputs are not in the repository.** `data_raw/` is git-ignored because of its size, so the manifest can prove that a
  copy is the right one but cannot supply it. Keep a backup of `data_raw/`. Fetching again may return newer data.
- **Mode matters.** This baseline is a VIIRS build. Without the VIIRS cache the pipeline makes a seed build, which places private
  light by Census housing and gives different numbers. `build.mode` in the manifest says which one you have.
- **Missing inputs, recorded rather than replaced:** FDOT's District 2 lighting layer is no longer published and Alachua
  County's Cityworks endpoint did not answer (both under `data_status`). Those counts are modeled.
- **Exports hold today's date.** The PDF differs byte for byte between runs; the test compares its text.
- Every number is an uncalibrated planning projection. Magnitudes are mag/arcsec²; larger is darker.
