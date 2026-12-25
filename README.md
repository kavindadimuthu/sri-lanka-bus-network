# Sri Lanka inter-provincial bus network

Every inter-provincial bus route, stop and fare in the National Transport Commission (NTC) fare table, with
located stops, road shapes and quality flags, ready for mapping and analysis.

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
| `registry/stop_ids.csv` | yes | permanent stop ID history; never edit by hand except to fix a match |
| `scripts/` | yes | the full pipeline, PDF to dataset; run it with `scripts/run_pipeline.sh` |
| `validation/route_122/` | yes | independent hand-checked route used to measure accuracy (not part of the data) |
| `osm/`, `admin/`, `work/`, `cache/`, `.env` | no | downloads, intermediate files, API cache, secrets |

## Stop IDs

`LKnnnnn` IDs are permanent. Each build matches its stops to `registry/stop_ids.csv` (same name within 2.5 km,
or any name within 75 m), reuses those IDs, gives new stops the next free number and marks stops that
disappeared as `retired`. Retired IDs are never given to a different stop. The changes of each build are written
to `work/stop_id_changes.json` for the changelog.

## Making a new release

1. Make the fixes; for a new NTC fare table, change `VERSION` to the new date with `-r1`, otherwise bump `rN`.
2. Run `scripts/run_pipeline.sh` (add `--from <stage>` for earlier stages; see `--list` and [dataset/README.md](dataset/README.md#reproduce)). It starts the OSRM container if needed.
3. Read `work/stop_id_changes.json` and check `git diff --stat dataset/ registry/`; add a CHANGELOG entry.
4. `scripts/run_pipeline.sh --only package` builds `releases/<version>/` (zips, map, `SHA256SUMS`).
5. Commit, then tag: `git tag -a v<version> -m "<version>"`.
6. Push, create a GitHub Release for the tag and upload the files from `releases/<version>/`.
