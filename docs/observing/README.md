# Sky-meter readings

- [uf-pilot-protocol.md](uf-pilot-protocol.md): one-page draft of a three-site pilot. Not yet reviewed by UF.
- [sqm-template-v1.csv](sqm-template-v1.csv): the file observers fill in. Delete the made-up example row.
- [calibration-plan.md](calibration-plan.md): how the readings will test a correction to the model, fixed before any existed.

```bash
.venv/Scripts/python -m ingest.sqm data_private/sqm/my-readings.csv
```

This prints how many readings were accepted and refused, with reasons, and writes `my-readings.report.json` beside the file. The
report lists every refused line and a draft summary for each station.

**Privacy.** Put raw files in `data_private/`, which git ignores; the importer refuses files under `web/`, where everything is
published. The summary leaves out stations marked `location_public: no` or `reuse: private`, rounds `1km` positions to two
decimals and gives no position for `county`. It's a draft: publish it only after the observers and Jay approve it.

**Independence.** The model's fit doesn't read these files, and a test checks that. They are kept to test the model.
`python -m analysis.calibration.benchmark` scores the model on them once there are at least five places in each county. Private readings
count too, but their stations are never named.

## Columns, version 1
| Column | Allowed | Refused when |
| --- | --- | --- |
| `template_version` | `1` | anything else |
| `station` | a short name | empty |
| `instrument_model` | SQM-L, SQM-LE, SQM-LU, SQM-LU-DL, SQM-LR | the first wide-angle SQM, or a phone app |
| `instrument_id` | serial number | empty |
| `utc` | `2027-02-10T07:15:00Z` | no time zone, in the future, Sun above −18°, or Moon up |
| `local_time` | `02:15`, Eastern, as the observer's watch showed | more than 5 minutes from `utc`. This catches local time typed as UTC |
| `lat`, `lon` | decimal degrees | not in Florida |
| `location_precision_m` | meters | over 500 |
| `location_public` | `exact`, `1km`, `county`, `no` | anything else |
| `reading` | 14 to 22.3 | outside that range |
| `units` | `mag/arcsec2` | missing, or another unit |
| `pointing` | `zenith` | anything else |
| `cloud` | `clear` | anything else |
| `local_light` | `none` | anything else |
| `reuse` | `open`, `summary`, `private` | anything else |
| `notes` | free text | never. Don't put names or gate codes here |

The same meter and minute twice is a duplicate. Readings outside 1 to 4 am are accepted and counted separately, because the
model describes those hours. Sun and Moon positions use the app's own formulas (Moon good to about 0.3°).

The template follows the project's design document and the draft protocol above. No UF protocol exists yet; if UF asks for
other fields, that becomes version 2.
