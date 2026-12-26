# Sri Lanka inter-provincial bus network (NTC routes, stops and fares)

A route-level and stop-level dataset of Sri Lanka's **inter-provincial bus routes**, built from the
National Transport Commission (NTC) fare tables *"Normal Fares (Effect from 2026-07-06)"* (906 pages, Sinhala,
legacy Thibus font), decoded to Unicode, geolocated, verified and enriched.

Built 2026-12-27.

## At a glance

| | |
|---|---:|
| Routes | **630** (80 base, 297 variants, 253 combined/through routes) |
| Route-stop rows (fare stages) | **62,614** |
| Physical stops | **5,243** (5,243 with coordinates) |
| Routes crossing a province boundary | 623 |
| Route length (road, km) | median 175, max 628 |
| Road km per fare stage | median 1.99 (5th-95th pct 1.75-2.17) |
| Fare scale | stages 1-350: normal Rs. 34-2,902, semi-luxury Rs. 51-4,353, luxury Rs. 66-5,571 |

**Stop position quality** (route-stop rows, i.e. weighted by use): high 50.8%,
medium 19.6%, low/estimated 29.7%, none 0.0%.
Every stop carries `loc_method` and `loc_confidence`, so you can filter by quality.

## Files

| file | content |
|---|---|
| `routes.csv` | one row per route: origin/destination, via, stage count, full fare, road length, provinces/districts, quality shares |
| `stops.csv` / `stops.geojson` | one row per physical stop: names (si/en/ta), type, coordinates, admin areas, elevation, location provenance |
| `route_stops.csv` | ordered stop sequence of every route with fare from origin, cumulative road km, QA flags |
| `route_shapes.geojson` | road geometry of every route (OSRM on OpenStreetMap roads, through the route's stops; expressways excluded) |
| `fare_scale.csv` | national fare scale: fare for N stages travelled, for normal, semi-luxury and luxury buses |
| `sri_lanka_bus_network.gpkg` | GeoPackage with layers `stops`, `route_shapes`, `route_stops` |
| `timetable_sources.csv` | the timetables used (NTC), with service type, day type and effective date |
| `trips.csv` | one row per scheduled bus from those timetables |
| `trip_times.csv` | time of each trip at every stop of its route: printed in the timetable or estimated between printed times |
| `gtfs_subset/` | GTFS: `agency.txt`, `stops.txt`, `routes.txt`, `shapes.txt`, plus `trips.txt`, `stop_times.txt`, `calendar.txt` and `feed_info.txt` for the routes with a timetable |
| `network_map.html` | interactive map (open in a browser) |
| `provenance/` | decision log: why each route stop, stop and route looks the way it does (see DATA_DICTIONARY.md) |
| `DATA_DICTIONARY.md` | every field explained |
| `QA_REPORT.md` | verification results and known limitations |

## How fares work

The route PDF lists, for each route, the normal fare from the origin to every fare stage. The fare depends
only on the number of stages travelled. Fare between stops *a* and *b* of one route =
`fare_scale[|stage_b - stage_a|]` (this is the rule printed on the source pages).

The fares come from NTC's national fare tables, published with each revision for three service types
(normal, semi-luxury, luxury; stages 1-350) and typed into `sources/fare_tables/2026-07-06.csv`. Every fare printed in
the route PDF is checked against the normal table (62,614 rows; misprints corrected: 1).

Semi-luxury and luxury fares are what those services charge for the same stages. The source does not say which
routes have semi-luxury or luxury buses, so the dataset gives their fares for every route without implying the
service exists. Expressway services have their own fares and are not covered.

## How it was built

1. **Extraction** - every page parsed at character level (pdfplumber); the PDF's fake-bold duplicate glyphs removed.
2. **Decoding** - a Thibus -> Unicode Sinhala decoder written for this font (glyph table read from the font itself;
   handles the visually-ordered prefix vowel sign and conjuncts). Verified against hand-read names and against
   Tesseract Sinhala OCR of all 906 pages.
3. **Location** - (a) OpenStreetMap: names matched (Sinhala and romanised) and a per-route Viterbi search keeps
   stops in route order at plausible distances for their stage gap; (b) inconsistent matches rejected by road
   distance vs stage gap (local OSRM); (c) Google Maps (Places Text Search, Geocoding) for stops OSM could not
   place, accepting only results on the route's road, near the stage-based estimate, with a matching name;
   (d) cross-route sharing - a stop found on one route is reused by other routes that pass it;
   (e) remaining stops placed on the road between located neighbours by fare stage (`route_interpolated`).
   (f) Google bus-stop pins: every saved Places response is scanned for places typed as bus stops; a pin whose
   name matches (NTC abbreviations such as ප්‍රා:ලේ = DS Office expanded, spelling and spacing folded) and lies near
   where the route puts the stop replaces a village/area centre, an estimate or a nearby matched place
   (`google_bus_stop`). Geocoding answers that are only an area centre or a road are not used for junctions,
   schools, offices, temples and other named facilities.
   All road paths avoid expressways (normal-fare buses do not use them): the local router is queried with
   `exclude=motorway`. Ordinary roads that OSM tags as motorway are reclassified first
   (`scripts/osm_routing_overrides.py`: B658 Padawkema-Udamattala-Andarawewa Road, Golden Gate Kalyani bridge).
4. **Consolidation** - occurrences of the same name at the same place (across routes) merged into one stop.
5. **Enrichment** - English names (common map spelling where a map match exists, else romanised), Tamil names
   from OSM where available, province / district / DS division / GN division (geoBoundaries), elevation (Google
   Elevation API), road lengths and per-leg distances.

## Sources and licences

* NTC fare tables (2026-07-06) - primary source for routes, stop names, order and stages.
* NTC national fare tables (2026-07-06; normal, semi-luxury, luxury, stages 1-350) - fares.
* NTC bus timetables (from NTC's timetable page, ntc.gov.lk) - trips and times for the routes in `timetable_sources.csv`.
* OpenStreetMap contributors - road network, stop/place matches (ODbL 1.0). **This dataset contains data derived
  from OpenStreetMap and is distributed under the Open Database License (ODbL) 1.0** - attribution
  "© OpenStreetMap contributors" required; share-alike applies to derived databases.
* Google Maps Platform - Places, Geocoding and Elevation results used for some stop positions (`loc_method =
  google_*`), English names and elevation. Check Google Maps Platform Terms before redistributing; rows with
  `loc_method` starting `google_` and the `elevation_m` column can be removed to get an OSM/NTC-only build.
* geoBoundaries (ADM1/ADM2: OSM/Wambacher ODbL; ADM3/ADM4: OCHA ROAP / Survey Dept., CC BY 3.0 IGO) for admin areas.

## Reproduce

Requirements: Python venv with `pdfplumber shapely rapidfuzz osmium geopandas pyogrio`, Tesseract (`sin`) for the
OCR check, Docker for a local OSRM router (the `router` stage builds it from the Geofabrik Sri Lanka extract with road-class fixes
and creates the `osrm-lk` container), and a
Google Maps key in `.env` (only for the Google stage). Everything runs through one script:

```bash
scripts/run_pipeline.sh                          # rebuild outputs from the located stops (build -> docs)
scripts/run_pipeline.sh --from extract           # everything from the PDF, reusing saved Google results
scripts/run_pipeline.sh --from locate --with-google   # re-run stop location including Google (uses API quota)
scripts/run_pipeline.sh --list                   # stages and what they do
```

Stages, in order (scripts in `../scripts/`):

1. `extract` - `extract_pdf.py`: PDF -> `work/pages_raw.json`
2. `merge` - `merge_routes.py`: route codes, multi-page routes joined, titles decoded -> `work/routes_merged.json`
3. `ocr` - `verify_decoder.py`: OCR cross-check of the Thibus decoder (optional, `--with-ocr`)
4. `osm` - `osm_features.py`: OSM stops/places/POIs -> `work/osm_features.json`
5. `locate` - `locate_osm.py` + `route_geometry.py`: OSM matching, per-route Viterbi, road paths, interpolation
6. `google` - `locate_google.py` (3 passes), `locate_google_nearby.py` (+ `REFINE_PLACES=1`), `locate_terminals.py` (optional, `--with-google`)
7. `local` - `route_geometry.py`, `locate_local.py`, `USE_LOCAL=1 route_geometry.py`: relaxed local OSM matching
8. `build` - `build_dataset.py`, then `export` (`export_dataset.py`), `timetables` (`timetables.py --write`), `map` (`make_map.py`), `docs` (`write_docs.py`)
9. `package` - `package_release.py`: release zips + checksums (`--package`)

Stop IDs are matched to `../registry/stop_ids.csv` during `build_dataset.py` (see the project README), so a
rebuild keeps every existing ID. `package_release.py` packs the release files.

Every Google call goes through `common.google()`, which caches responses and stops each SKU at 90% of its monthly
free cap (`google_usage_ledger.json`).
