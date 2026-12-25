# Sri Lanka inter-provincial bus network

Every inter-provincial bus route, stop and fare in the National Transport Commission (NTC) fare table, with
located stops, road shapes and quality flags, ready for mapping and analysis.

- **Website:** [Pathfinder LK](https://pathfinder-lk.vercel.app): route finder, route and stop directories, and community
  corrections (code in [web/](web/README.md)).
- **Data and documentation:** [dataset/README.md](dataset/README.md), [field definitions](dataset/DATA_DICTIONARY.md),
  [quality report](dataset/QA_REPORT.md)
- **Version history:** [CHANGELOG.md](CHANGELOG.md) (current version in [VERSION](VERSION))
- **Licence:** data ODbL 1.0 (contains OpenStreetMap data), code MIT. See [LICENSE](LICENSE).

## What is where

| Path | In git | Contents |
|---|---|---|
| `dataset/*.csv`, `stops.geojson`, docs | yes | the dataset tables |
| `dataset/provenance/` | yes | decision log: why each route stop, stop and route looks the way it does |
| `dataset/*.gpkg`, `route_shapes.geojson`, `gtfs_subset/`, `network_map.html` | no (too large) | attached to each GitHub Release |
| `review/` | yes | manual review verdicts, decisions, random sample, triage report |
| `registry/stop_ids.csv` | yes | permanent stop ID history; never edit by hand except to fix a match |
| `scripts/` | yes | the full pipeline, PDF to dataset; run it with `scripts/run_pipeline.sh` |
| `validation/route_122/` | yes | independent hand-checked route used to measure accuracy (not part of the data) |
| `osm/`, `admin/`, `work/`, `cache/`, `.env` | no | downloads, intermediate files, API cache, secrets |

## Stop IDs

`LKnnnnn` IDs are permanent. Each build matches its stops to `registry/stop_ids.csv` (same name within 2.5 km,
or any name within 75 m), reuses those IDs, gives new stops the next free number and marks stops that
disappeared as `retired`. Retired IDs are never given to a different stop. The changes of each build are written
to `work/stop_id_changes.json` for the changelog.

## Reviewing the data by hand

1. On the computer: `python scripts/review_server.py` (serves the map on port 8123 to your Wi-Fi).
2. On a phone in the same Wi-Fi: open `http://<computer address>:8123/network_map.html`, tab **Review**.
3. Work through the **Priority list** (likely problems first) and the **Random sample** (150 stops, for a measured
   accuracy figure). For each stop, route stop or route choose ✓ correct, ⚠ suspect (reason + note), ✎ suggest a fix
   (drag the pin, correct a name/type, "same stop as…"), or skip. Verdicts go to `review/reviews.csv`; nothing in the
   data changes until a fix is accepted.
4. At release time: `scripts/run_pipeline.sh --only triage` writes `review/triage_report.md` (open items with automatic
   checks); decide each with `python scripts/review_resolve.py <review_id> accept|reject|needs-info --reason "..."`;
   then rebuild. Accepted fixes are applied, verified stops are marked `review_status = verified`, and verifications
   of stops that changed since become stale and return to the list.

## Making a new release

1. Make the fixes; for a new NTC fare table, change `VERSION` to the new date with `-r1`, otherwise bump `rN`.
2. Run `scripts/run_pipeline.sh` (add `--from <stage>` for earlier stages; see `--list` and [dataset/README.md](dataset/README.md#reproduce)). It starts the OSRM container if needed.
3. Read `work/stop_id_changes.json` and check `git diff --stat dataset/ registry/`; add a CHANGELOG entry.
4. `scripts/run_pipeline.sh --only package` builds `releases/<version>/` (zips, map, `SHA256SUMS`).
5. Commit, then tag: `git tag -a v<version> -m "<version>"`.
6. Push, create a GitHub Release for the tag and upload the files from `releases/<version>/`.
