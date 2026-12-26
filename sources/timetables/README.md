# Bus timetables

Official timetables, typed from the source documents. The pipeline stage `timetables`
(`scripts/timetables.py --write`) checks them and turns them into `dataset/trips.csv`,
`dataset/trip_times.csv`, GTFS trips and journey times. Design: `docs/design/timetables.md`.

## ntc/: NTC timetables

Source: NTC's timetable page (`https://www.ntc.gov.lk/Bus_info/time_table.php`), which links Google Drive
folders of PDFs (normal-road timetables, expressway timetables, operator timecards). Timecards (bus rotas with
registration numbers) are not used.

* `sources.csv`: one row per timetable document.

  | field | description |
  |---|---|
  | source_id | `ntc-<route>-<service>[-<day type>]-<effective date>` |
  | route_ids | dataset routes it covers, `;`-separated (short trips may run on variants, e.g. 001-003) |
  | title | short title |
  | service | `normal`, `semi_luxury` or `luxury` |
  | days | `all`, `normal_day` or `special_day` |
  | effective_date | as printed (`ක්‍රියාත්මක දිනය`) |
  | seen_date | when it was downloaded |
  | length_km | route length printed in the footer |
  | running_times | section running times from the footer: `A-B 1:30; B-C 0:50` (point names as in `points.csv`) |
  | file, source_url | file name inside the Drive folder, and the folder link |
  | notes | anything left out or needing care |

* `points.csv`: timing point name -> dataset `stop_id` (`match` says exact or approximate).

* `<source_id>__<from>-<to>.csv`: one file per direction (and per day type if one PDF holds several),
  laid out like the printed table:

  | column | content |
  |---|---|
  | trip | row number |
  | ends_at | timing point where a short trip ends (blank = the last column) |
  | note | as printed, in English: `starts at Dickwella 2:35`, `continues to Polonnaruwa` |
  | operator | `SLTB` or `private` where printed (optional column) |
  | one column per timing point | time as printed, `H:MM` 24-hour; blank where none is printed |

  Times after midnight are written as printed (`0:15`): along a trip they are read as the next day.

Never type bus registration numbers, NTC permit numbers, phone numbers or people's names.

## Adding or replacing a timetable

1. Download the PDF from NTC's folder. Add a row to `sources.csv` (new `source_id` with the new effective date;
   for a replacement, remove the old row and its files).
2. Type each direction into its CSV (by hand or with an AI agent reading the PDF). Scans can be OCR'd, but
   read every flagged row by eye.
3. Add any new timing points to `points.csv` (pick the stop on the route; mark approximate matches).
4. Check: `.venv/bin/python scripts/timetables.py`. It reports bad or non-increasing times, rows out of
   order, implausible speeds against the dataset's road distances, and unknown points or routes. Fix against
   the PDF and spot-check a few rows by eye.
5. Rebuild from the timetables stage: `scripts/run_pipeline.sh --from timetables` (updates the dataset
   files, docs and website data), then commit and push.
