#!/usr/bin/env python3
"""Write dataset/README.md, DATA_DICTIONARY.md and QA_REPORT.md from the built data."""
import csv, json, os, sys, collections, statistics, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, WORK

OUT = os.path.join(ROOT, "dataset")
D = json.load(open(os.path.join(WORK, "dataset_build.json")))
FT_ = D["fare_tables"]; FT_TOP = str(max(map(int, FT_)))
FMIS = D.get("fare_mismatches", [])
fmis_txt = "; ".join(f"route {m['route_id']} stage {m['stage']}: printed Rs. {m['printed']:,.0f}, table Rs. {m['table']:,.0f} (route on PDF pages {'-'.join(map(str, (m['pages'][0], m['pages'][-1]))) if len(m['pages']) > 1 else m['pages'][0]})" for m in FMIS) or "none"
S, RS, R = D["stops"], D["route_stops"], D["routes"]
# timetables (pipeline stage "timetables" writes these after "export")
_tp = lambda f: os.path.join(ROOT, "dataset", f)
TS = list(csv.DictReader(open(_tp("timetable_sources.csv")))) if os.path.exists(_tp("timetable_sources.csv")) else []
TR = list(csv.DictReader(open(_tp("trips.csv")))) if os.path.exists(_tp("trips.csv")) else []
RJ = {r["route_id"]: r for r in csv.DictReader(open(_tp("routes.csv")))} if os.path.exists(_tp("routes.csv")) else {}
tt_routes = sorted({t["route_id"] for t in TR})
est = [r for r in RJ.values() if r.get("journey_min_source") == "estimated" and r.get("journey_min") and r["length_km"]]
KMH = statistics.median(float(r["length_km"]) / (int(r["journey_min"]) / 60) for r in est) if est else 0
n_gtfs_trips = sum(1 for t in TR if t["days"] != "special_day")
n_scan = sum(1 for t in TS if "scanned" in t["notes"])
n_text = len(TS) - n_scan
ocr = [l for l in open(os.path.join(WORK, "ocr_check.log"), encoding="utf-8")][:1]
ledger = json.load(open(os.path.join(ROOT, "google_usage_ledger.json")))
TODAY = datetime.date.today().isoformat()

located = [s for s in S if s["lat"] is not None]
cls = collections.Counter(s["loc_confidence_class"] for s in S)
meth = collections.Counter(s["loc_method"] for s in S)
rs_cls = collections.Counter(("high" if r["loc_confidence"] >= 0.8 else "medium" if r["loc_confidence"] >= 0.55 else "low" if r["loc_confidence"] > 0 else "none") for r in RS)
rs_meth = collections.Counter(r["loc_method"] for r in RS)
kmps = [r["km_per_stage"] for r in R if r["km_per_stage"]]
lens = [r["length_km"] for r in R if r["length_km"]]
types = collections.Counter(r["route_type"] for r in R)
prov = collections.Counter(s["province"] for s in located)
interprov = sum(1 for r in R if r["n_provinces"] > 1)
flags = collections.Counter(f for r in RS for f in (r["flags"].split(";") if r["flags"] else []) if f)
gap_flags = sum(v for k, v in flags.items() if k.startswith("source_stage_gap"))
stypes = collections.Counter(s["stop_type"] for s in S)


def pct(a, b):
    return f"{100 * a / b:.1f}%" if b else "-"


def table(counter, total, names=None):
    rows = ["| value | count | share |", "|---|---:|---:|"]
    for k, v in counter.most_common():
        rows.append(f"| {names.get(k, k) if names else k} | {v:,} | {pct(v, total)} |")
    return "\n".join(rows)


METHOD_DESC = {
    "osm_bus_station": "matched to an OpenStreetMap bus station with the same name",
    "osm_bus_stop": "matched to an OpenStreetMap bus stop with the same name",
    "osm_feature": "matched to a named OSM junction / bridge / railway station",
    "osm_poi": "matched to a named OSM school, temple, hospital, police station, etc.",
    "osm_place": "matched to an OSM place (town/village/hamlet) and moved onto the route's road",
    "google_bus_stop": "matched to a Google Maps bus-stop pin with the same name (from saved Places results)",
    "google_place": "matched to a Google Maps place (Places Text Search) on the route's road",
    "google_geocode": "matched to a Google Geocoding result (locality) on the route's road; area-centre or road answers are not used for named facilities",
    "route_interpolated": "not found on any map; placed on the route's road between the nearest located stops, by fare stage",
    "route_extrapolated": "not found; beyond the last located stop of its route - position is a rough estimate",
    "unlocated": "no position (route had too few located stops)",
}

readme = f"""# Sri Lanka inter-provincial bus network (NTC routes, stops and fares)

A route-level and stop-level dataset of Sri Lanka's **inter-provincial bus routes**, built from the
National Transport Commission (NTC) fare tables *"Normal Fares (Effect from 2026-07-06)"* (906 pages, Sinhala,
legacy Thibus font), decoded to Unicode, geolocated, verified and enriched.

Built {TODAY}.

## At a glance

| | |
|---|---:|
| Routes | **{len(R):,}** ({types['base']} base, {types['variant']} variants, {types['combined']} combined/through routes) |
| Route-stop rows (fare stages) | **{len(RS):,}** |
| Physical stops | **{len(S):,}** ({len(located):,} with coordinates) |
| Routes crossing a province boundary | {interprov} |
| Route length (road, km) | median {statistics.median(lens):.0f}, max {max(lens):.0f} |
| Road km per fare stage | median {statistics.median(kmps):.2f} (5th-95th pct {sorted(kmps)[len(kmps)//20]:.2f}-{sorted(kmps)[-len(kmps)//20]:.2f}) |
| Fare scale | stages 1-{FT_TOP}: normal Rs. {FT_['1']['normal']:.0f}-{FT_[FT_TOP]['normal']:,.0f}, semi-luxury Rs. {FT_['1']['semi_luxury']:.0f}-{FT_[FT_TOP]['semi_luxury']:,.0f}, luxury Rs. {FT_['1']['luxury']:.0f}-{FT_[FT_TOP]['luxury']:,.0f} |

**Stop position quality** (route-stop rows, i.e. weighted by use): high {pct(rs_cls['high'], len(RS))},
medium {pct(rs_cls['medium'], len(RS))}, low/estimated {pct(rs_cls['low'], len(RS))}, none {pct(rs_cls['none'], len(RS))}.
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
(normal, semi-luxury, luxury; stages 1-{FT_TOP}) and typed into `{D['fare_table_source']}`. Every fare printed in
the route PDF is checked against the normal table ({len(RS):,} rows; misprints corrected: {len(FMIS)}).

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
"""

dd = """# Data dictionary

## stops.csv / stops.geojson (one row per physical stop)

| field | type | description |
|---|---|---|
| stop_id | text | permanent identifier `LKnnnnn`, kept across releases via `registry/stop_ids.csv`; never reused for another stop |
| name_si | text | Sinhala name, normalised spelling (e.g. `නැවතුම්පොල` -> `නැවතුම්පොළ`) |
| name_en | text | English name: common map spelling (OSM/Google) when matched, else romanised from Sinhala; type suffix added (Junction, Bus Stand, ...) |
| name_ta | text | Tamil name where known (OpenStreetMap name:ta, or Google Maps Tamil display name) |
| name_ta_source | text | osm or google |
| stop_type | text | parsed from the name: bus_stand, junction, school, religious, hospital, police, post_office, railway_station, depot, military, bridge, culvert, bend, km_post, town, road, market, office, locality |
| lat, lon | float | stop position (WGS84), on the route's road |
| province, district, ds_division, gn_division | text | administrative areas containing the stop |
| elevation_m | float | ground elevation (Google Elevation API) |
| n_routes | int | number of routes serving the stop |
| is_terminal | bool | the stop is the first or last stop of at least one route |
| loc_method | text | how the position was obtained (see table below) |
| loc_confidence | float 0-1 | confidence in the position |
| loc_confidence_class | text | high (>=0.8), medium (0.55-0.8), low (<0.55), none |
| loc_source_id | text | source feature: `osm:node/<id>`, `osm:way_or_relation/<id>` or `google:<place_id>` |
| loc_source_name | text | name of the matched source feature |
| loc_name_match | float | name similarity between the stop and the source feature (0-1) |
| raw_lat, raw_lon | float | original coordinates of the source feature (before moving onto the road) |
| loc_offset_road_m | int | distance between the source feature and the on-road stop point |
| loc_n_occurrences | int | number of route-stage rows merged into this stop |
| loc_spread_m | int | largest distance between the merged occurrences' positions |
| loc_checks | text | checks passed: on_route_road / off_road_snapped, route_order_ok, stage_distance_ok / stage_distance_outlier, multi_route_agree, neighbour_distance_outlier (a route appearance is far from its neighbours; see `far_from_neighbours`) |
| loc_review | text | same as review_status (kept for compatibility) |
| loc_updated | date | build date |
| name_si_source_variants | text | the exact spellings found in the PDF (pipe-separated) |
| route_ids | text | routes serving the stop (semicolon-separated) |
| review_status | text | manual review: `verified` (checked by hand, still matches), `corrected` (an accepted fix was applied), `suspect` (an open doubt or suggested fix), `auto` (not reviewed) |
| last_reviewed | date | latest manual review of this stop |

### loc_method values

| value | meaning |
|---|---|
""" + "\n".join(f"| {k} | {v} |" for k, v in METHOD_DESC.items()) + """
| manual_review | position set by an accepted manual-review fix (`loc_source_id` = `review:<review_id>`) |

## route_stops.csv (one row per route and fare stage)

| field | description |
|---|---|
| route_id | NTC route number |
| stage | fare stage number as printed (0 = origin) |
| stop_id | stop (-> stops.csv) |
| name_si | normalised Sinhala name of this stage on this route |
| name_si_source | exact decoded text from the PDF |
| name_en | English stop name |
| fare_lkr | normal fare from the origin to this stage (LKR) |
| cum_km | road distance from the first located stop of the route |
| leg_km | road distance from the previous located stop |
| lat, lon | stop position |
| loc_method, loc_confidence | provenance of the position used for this row |
| flags | `source_stage_gap_N` (PDF skips N stage numbers before this row), `leg_distance_outlier`, `source_fare_corrected` (the PDF prints a wrong fare here; corrected from NTC's national fare table), `far_from_neighbours` (found stop more than 1.3x and 8 km farther, in a straight line, from the found stops around it than the fare stages allow: likely a different place with the same name) |
| review_status | manual review of this route stop (`verified`, `corrected`, `suspect`), empty if none |

## routes.csv

| field | description |
|---|---|
| route_id | NTC route number as printed (e.g. `122/210`, `004-001-001`, `015/087/759`) |
| route_base | leading route number |
| route_type | base, variant (`-NNN` suffix) or combined (`/` - a through route over several routes) |
| component_routes | route numbers joined by `/` in the code |
| origin_si, destination_si, origin_en, destination_en | from the page title |
| via_si, via_en | "via" towns printed under the title |
| first_stop_id, last_stop_id | terminal stops |
| n_stops_listed, max_stage | rows printed / highest stage number |
| source_stage_gaps | stage numbers missing in the PDF |
| full_fare_lkr | normal fare origin -> destination |
| full_fare_semi_luxury_lkr, full_fare_luxury_lkr | the same trip at semi-luxury and luxury fares (whether such buses run on the route is not in the source) |
| length_km | road length through the located stops |
| km_per_stage | length_km / max_stage (typically ~2.0) |
| provinces, districts, n_provinces, n_districts | areas traversed, in route order |
| share_high_conf, share_located_from_source, share_interpolated | quality of the route's stop positions |
| source_pages | PDF page numbers |
| fare_effective_date | 2026-07-06 |
| review_status | manual review of the whole route: `verified`, `suspect`, `auto` |
| journey_min | typical journey time origin -> destination in minutes |
| journey_min_source | `timetable` (median of the route's timetable trips), `timetable_luxury` / `timetable_semi_luxury` (only a luxury or semi-luxury timetable exists), `estimated` (road length at a speed that rises with route length, fitted to the routes that have a timetable) |

## timetable_sources.csv

| field | description |
|---|---|
| source_id | timetable id: publisher, route, service, day type, effective date |
| publisher | `NTC` |
| route_ids | routes the timetable covers (`;`-separated) |
| title, service, days | title; `normal` / `semi_luxury` / `luxury`; `all` (every day), `normal_day`, `special_day` (NTC does not say which days are special) |
| effective_date, seen_date | when the timetable took effect; when it was downloaded |
| length_km, running_times | route length and section running times printed on the timetable |
| source_url, file | NTC's Google Drive folder and the file in it |
| notes | what was left out or needs care |

## trips.csv

| field | description |
|---|---|
| trip_no | trip number (key used in `trip_times.csv`) |
| trip_id | `<source_id>:<direction>:<row>` |
| route_id, source_id, direction | route, timetable and direction (`<from>-<to>` as printed) |
| from_stop_id, to_stop_id | first and last stop with a time |
| service, days | from the timetable |
| operator | `SLTB` or `private` where the timetable prints it, else empty |
| note | as printed: buses starting or ending elsewhere (`starts at Dickwella 2:35`, `continues to Polonnaruwa`) |
| departure, arrival | first and last time (`H:MM`; after midnight past 24:00, as in GTFS) |
| n_timetable_times | times printed for this trip (the rest are estimated) |
| effective_date | of the timetable |

## trip_times.csv

| field | description |
|---|---|
| trip_no, seq | trip (`trips.csv`) and stop order along the trip |
| stage, stop_id | fare stage and stop on the route (`route_stops.csv`) |
| time | `H:MM` (past 24:00 after midnight) |
| kind | `timetable` (printed), `section_time` (from the timetable's section running times), `estimated` (between those, by road distance) |

## fare_scale.csv

| field | description |
|---|---|
| stages_travelled | number of fare stages between boarding and alighting |
| fare_lkr | normal fare (LKR) |
| fare_semi_luxury_lkr | semi-luxury fare (LKR) |
| fare_luxury_lkr | luxury fare (LKR) |

## review/ (manual review, in the repository)

| file | contents |
|---|---|
| reviews.csv | every verdict, never edited: review_id, created_utc, reviewer, dataset_version, target_type (`stop`, `route_stop`, `route`), target_id, verdict (`verified`, `suspect`, `suggest`), reasons, note, suggested values (`sug_*`), whether it is part of the random sample, and a snapshot of the data as it was seen (`snap_*`) |
| resolutions.csv | the decision on each suspect / suggestion: `accepted`, `rejected` or `needs_info`, who, when, why, and optional final values that override the suggestion |
| sample_<version>.csv | the fixed random sample (50 stops per confidence class) used for the measured accuracy in QA_REPORT.md |
| triage_report.md | open items with automatic checks and research, prepared for the next release (`scripts/review_triage.py`) |

A verification stops counting when the stop later moves more than 25 m or is renamed. Accepted fixes are applied by
`build_dataset.py` (positions become `loc_method = manual_review`) and recorded in the decision log (`manual_review`).

## provenance/ (decision log)

These tables record the decisions behind every position, merge and name, so any row can be traced and challenged.
Appearance keys are `route_id|stage`.

### provenance/route_stop_decisions.csv (one row per route stop)

| field | description |
|---|---|
| route_id, stage, stop_id, name_si_source | the route stop (as printed in the PDF) and the stop it belongs to |
| decision | `matched`: own candidate accepted after the route checks; `borrowed_from_other_route`: no own match, took the position of the same-named stop found on another route after checking it lies on this route's road; `estimated_between_neighbours`: placed on the road in proportion to fare stages between the located stops before and after it; `estimated_beyond_last_found_stop`: no located stop on one side, placed at the nearest located stop with a large uncertainty; `not_located` |
| row_loc_method, row_confidence | this appearance's own method and confidence (the stop as a whole may use a better appearance) |
| candidate_layer | where the accepted candidate came from: `google_pin` (a Google bus-stop pin with the same name, from saved Places results; `search_query_note` says what it replaced and how far it moved), `google`, `osm_local` (relaxed OSM match), `osm_route_match` (OSM matching along the route) |
| found_by | the search that found it, in words |
| candidate_id, candidate_name | OSM object or Google place accepted, and its name |
| candidate_name_score | name similarity 0-1 between the PDF name and the candidate |
| candidate_road_offset_m | distance from the candidate to the route's road |
| candidate_dist_from_expected_km | distance from where the fare stage predicted the stop |
| search_pass | Google pass: `text_search_pass1/2/3`, `nearby`, `nearby_refine_place`, `terminal` |
| search_query | text sent to Google |
| search_query_note | `saved at search time`, or `rebuilt from the saved search group` for results saved before release r2 |
| search_center_lat/lon, search_radius_km | where Google was asked to look |
| osm_route_match_id, osm_route_match_name, osm_route_match_score | the OSM matching result for this stage (kept even when a Google result replaced it) |
| osm_candidates_considered | OSM candidates scored for this stage |
| n_rejected, rejected_candidates | candidates refused, each with reason (`leg_distance`: road distance to the next located stop does not fit the fare stages; `stage_residual`: too far from where the stage number predicts; `weak_geocode`: Geocoding gave only an area centre, a road, or a place whose own name does not match, for a named facility) |
| placed_by_projection_detour | the candidate made the road path detour, so it was projected onto the path instead |
| borrowed_from, borrowed_dist_m | appearance whose position was borrowed, and how far it was from this stop's estimate |
| estimated_between_stages | the two located stages an estimated position lies between |
| estimated_from_stage | the located stage an edge estimate was taken from |
| reestimated_after_borrowing | estimate redone after a neighbour got a borrowed position |
| stop_representative, is_stop_representative | appearance the stop takes its position from; whether this is it |
| dist_to_stop_m | distance from this appearance's own position to the final stop position |
| manual_review | review whose accepted fix moved or reassigned this route stop |

### provenance/stop_decisions.csv (one row per stop)

| field | description |
|---|---|
| stop_id, name_si, stop_type, core_name_si | the stop and its name without the type word |
| position_from, position_from_reason | appearance whose position the stop uses (the highest-confidence one) |
| n_route_appearances, n_merge_links | appearances joined into the stop and links that joined them |
| name_en, name_en_source | English name and its source: `town_name_table` (fixed table of major towns), `matched_place_name` (name of the matched OSM/Google place), `osm_name_pairs` (OSM objects with both Sinhala and English names), `osm_name_pairs_word_by_word`, `km_post_rule`, `transliterated`, `manual_review` |
| nearest_same_name_stop, nearest_same_name_dist_m | closest other stop with the same name that was kept separate (possible duplicate if close) |
| manual_review, review_status | accepted review fixes applied to this stop, and its review status |

### provenance/stop_merges.csv (one row per merge link)

Only the links that joined two separate groups are listed (one fewer than the stop's appearances), so following them
connects every appearance of the stop.

| field | description |
|---|---|
| stop_id | stop the two appearances became |
| appearance_a, appearance_b | the two route appearances |
| distance_m | distance between their positions |
| rule | `both_located_within_500m`, `both_estimated_within_2500m`, `located_and_estimated_within_600m`, `same_source_within_1500m` (same OSM object or Google place), `manual_review_<review_id>` (joined by an accepted review); a rule ending in `(undone by manual review)` means a review later separated the two appearances |

### provenance/route_decisions.csv (one row per route)

| field | description |
|---|---|
| route_id, source_pages, n_pages_joined | PDF pages the route was read from |
| route_number_read_by | `title_pattern` (number at the start of the title), `title_first_token` (fallback for numbers with brackets), `header` |
| title_decoded_si, via_decoded_si | title and via line after decoding from the Thibus font |
| n_stages_listed, source_stage_gaps | stages in the PDF and stage numbers the PDF skips |
| shape_method, shape_stops_used | how the road shape was drawn and through how many stops |
| shape_stops_left_out, shape_left_out_reason | stops not used for the shape and why |
| leg_distance_outliers | route stops flagged `leg_distance_outlier` |
"""

# pilot comparison (route 122 located independently earlier with Google Places/Geocoding)
from common import hav as _hav
try:
    _pilot = {f["properties"]["seq"]: f for f in json.load(open(os.path.join(ROOT, "validation", "route_122", "stops_pilot.geojson")))["features"]}
    _d = [_hav((_pilot[r["stage"]]["geometry"]["coordinates"][1], _pilot[r["stage"]]["geometry"]["coordinates"][0]), (r["lat"], r["lon"]))
          for r in RS if r["route_id"] == "122/210" and _pilot[r["stage"]]["properties"]["method"] == "geocoded" and r["lat"] is not None]
    _d.sort()
    PILOT = (f"Route 122 (Colombo - Embilipitiya, 93 stops) was located first in a separate pilot (Google Places/Geocoding + manual "
             f"checks). Against the {len(_d)} pilot stops that were map-matched there, this dataset's positions differ by a median of "
             f"**{_d[len(_d)//2]:.0f} m** (75th pct {_d[int(len(_d)*.75)]:.0f} m, 90th pct {_d[int(len(_d)*.9)]:.0f} m); "
             f"{sum(x > 1000 for x in _d)} differ by more than 1 km.")
except Exception as e:
    PILOT = "pilot comparison unavailable"
leg_out = sum(1 for r in RS if "leg_distance_outlier" in (r["flags"] or ""))
far_out = [r for r in RS if "far_from_neighbours" in (r["flags"] or "")]

worst = sorted([r for r in R if r["km_per_stage"]], key=lambda r: abs(r["km_per_stage"] - 2.0), reverse=True)[:12]
lowq = sorted(R, key=lambda r: r["share_high_conf"])[:12]
qa = f"""# QA report

Built {TODAY}.

## 1. Extraction and decoding

* 906 pages -> {len(R)} routes (long routes span 2-4 pages and were joined), {len(RS):,} route-stage rows.
* Fares checked against NTC's national fare tables (`{D['fare_table_source']}`, stages 1-{FT_TOP}, three service
  types; the table passes its own checks: complete, rising steadily, fixed ratios between service types).
* Stage numbering: {sum(1 for r in R if r['source_stage_gaps'])} routes skip a stage number in the PDF itself
  (flagged `source_stage_gap_N`; nothing is missing from extraction).
* Fare misprints in the route PDF (corrected from the table, flagged `source_fare_corrected`): {fmis_txt}.
* Decoder check vs hand-read names (route 122, 93 names): all differences traced to the reader, PDF spelling or
  spacing; one glyph corrected (`’` = රැ). A second correction (`¡` = ඕ) came from rendering the font's glyphs
  next to the decoded text for every glyph with a low OCR agreement.
* Decoder vs Tesseract Sinhala OCR (all rows): {ocr[0].strip() if ocr else 'n/a'}. OCR itself is noisy on this
  bold legacy font; the per-glyph agreement was used to find glyphs to inspect, all of which were then checked visually.

## 2. Stop positions

### Physical stops by method
{table(meth, len(S))}

### Route-stage rows by method (weighted by use)
{table(rs_meth, len(RS))}

### Confidence (route-stage rows)
{table(rs_cls, len(RS))}

### Checks applied to every located stop
* **Route order** - stops of a route must appear in order along the road (Viterbi search).
* **Stage distance** - consecutive located stops must be a plausible distance apart for their stage gap; NTC
  stages are ~2 km of road (median {statistics.median(kmps):.2f} km/stage over all routes), so a stop whose
  along-road position deviates >1.2 km from what its neighbours predict is flagged `stage_distance_outlier`
  and its confidence lowered.
* **On the road** - every position is snapped onto the route's road; Google results more than 400 m (900 m for
  bus stands, schools, temples, hospitals) from the route's road were rejected.
* **Name match** - Sinhala or romanised name similarity >= 0.78 (Google) / 0.86 (OSM).
* **Cross-route agreement** - occurrences of a stop on different routes are merged only when they agree in position.
* **Pilot comparison** - route 122 (Colombo - Embilipitiya) was located independently first; see section 4.

## 3. Routes

* Road length median {statistics.median(lens):.0f} km; km per stage median {statistics.median(kmps):.2f}.
* Routes furthest from 2 km/stage (worth a look):

| route | origin - destination | km | stages | km/stage |
|---|---|---:|---:|---:|
""" + "\n".join(f"| {r['route_id']} | {r['origin_en']} - {r['destination_en']} | {r['length_km']} | {r['max_stage']} | {r['km_per_stage']} |" for r in worst) + f"""

* Routes with the lowest share of high-confidence stops:

| route | origin - destination | high-conf share | interpolated share |
|---|---|---:|---:|
""" + "\n".join(f"| {r['route_id']} | {r['origin_en']} - {r['destination_en']} | {r['share_high_conf']} | {r['share_interpolated']} |" for r in lowq) + f"""

## Timetables

{len(TS)} NTC timetables, {len(TR):,} trips on {len(tt_routes)} routes; {n_gtfs_trips:,} of them in GTFS
(special-day trips are left out of GTFS because NTC does not say which dates they run). Every trip passes
`scripts/timetables.py`: times valid and increasing, rows in order, speed between timing points 12-60 km/h
against the dataset's road distance (a few timetables carry a documented allowance where NTC itself prints a
faster or slower section). Timetables with a text layer were extracted by script ({n_text} of them). Scanned
ones ({n_scan}) were read by OCR: every cell that broke its table's pattern was re-read on its own and accepted
only when it matched the pattern, otherwise read by eye; a few small or faint ones were typed by hand from the
page image. Where several versions of a timetable exist, the newest is used.

## 4. Independent check (pilot route)

{PILOT}

Route-stop rows flagged `leg_distance_outlier` (road distance from the previous located stop implausible for the
stage gap): {leg_out:,} of {len(RS):,}.

Route-stop rows flagged `far_from_neighbours` (a found stop farther, even in a straight line, from the found stops
around it than the fare stages allow; usually a different place with the same name): {len(far_out):,}""" + (
": " + ", ".join(f"{r['route_id']} stage {r['stage']} {r['name_en']}" for r in far_out[:20]) if far_out else "") + f""".

## 5. Known limitations

* `route_interpolated` stops (mostly km posts, culverts, small hamlets, estates) are estimates: they are on the
  correct road and in the correct order, but their position along the road can be off by up to roughly a stage
  (~2 km). Filter with `loc_confidence_class` for precise work.
* `osm_place` positions are village/town centres moved onto the road; for large places the actual stop can be a few
  hundred metres away.
* One stop per place: the PDF lists each route in one direction, so stops are not split by side of the road.
* The same stop name can be written differently on different pages (`name_si_source_variants`).
* Timetables exist for {len(tt_routes)} of {len(R)} routes; other journey times are estimates from road length at a
  speed fitted to the timetabled routes (slower for short routes, faster for long ones), so hill routes are
  probably shown faster than reality. Timetables are schedules: actual times vary, and older ones (the oldest
  is {min((t["effective_date"] for t in TS if t["effective_date"]), default="-")}) may be out of date; some carry
  no date at all.

## 6. Google Maps Platform usage (this month, all within the free tier)

| SKU | requests | free cap |
|---|---:|---:|
""" + "\n".join(f"| {k} | {v:,} | {c:,} |" for k, v, c in [(k, v, {'geocoding': 10000, 'places_textsearch_legacy': 5000, 'places_textsearch_pro': 5000, 'place_details_essentials': 10000, 'nearby_search_pro': 5000, 'directions': 10000, 'routes_essentials': 10000, 'elevation': 10000, 'place_details_pro': 5000}.get(k, 0)) for k, v in sorted(list(ledger.values())[-1].items())]) + "\n"

# ---- manual review: coverage + accuracy measured on the fixed random sample
import review_lib as RL
from stop_ids import release_label as _rel
_revs, _res = RL.load_reviews(), RL.load_resolutions()
_st = collections.Counter(s.get("review_status", "auto") for s in S)
_vd = collections.Counter(r["verdict"] for r in _revs)
_open = sum(1 for r in _revs if r["verdict"] != "verified" and (r["review_id"] not in _res or _res[r["review_id"]]["status"] == "needs_info"))
_sp = os.path.join(RL.REVIEW_DIR, f"sample_{_rel()}.csv")
_sample = [l.strip().split(",") for l in open(_sp, encoding="utf-8").readlines()[1:]] if os.path.exists(_sp) else []
_last = {}
for r in _revs:
    if r["target_type"] == "stop":
        _last[r["target_id"]] = r
_sid = {s["stop_id"]: s for s in S}
_rows, _tot_w, _ok_w, _near_w, _min_n, _n_rev = [], 0, 0, 0, 10 ** 9, 0
for cls in ("high", "medium", "low"):
    ids = [a for a, b in _sample if b == cls]
    rv = [_last[i] for i in ids if i in _last]
    ok = sum(1 for r in rv if r["verdict"] == "verified")
    moves = [_hav((float(r["snap_lat"]), float(r["snap_lon"])), (float(r["sug_lat"]), float(r["sug_lon"])))
             for r in rv if r["verdict"] == "suggest" and r.get("sug_lat") and r.get("snap_lat")]
    near = ok + sum(1 for m in moves if m <= 200)
    sus = sum(1 for r in rv if r["verdict"] == "suspect")
    share = sum(1 for s in S if s.get("loc_confidence_class") == cls) / max(len(S), 1)
    _min_n, _n_rev = min(_min_n, len(rv)), _n_rev + len(rv)
    if rv:
        _tot_w += share; _ok_w += share * ok / len(rv); _near_w += share * near / len(rv)
    _rows.append(f"| {cls} | {len(ids)} | {len(rv)} | {ok} ({round(100 * ok / len(rv)) if rv else 0}%) | "
                 f"{near} ({round(100 * near / len(rv)) if rv else 0}%) | {len(moves)} | "
                 f"{round(statistics.median(moves)) if moves else '-'} | {sus} |")
_acc = (f"Weighted by how common each class is, an estimated **{round(100 * _ok_w / _tot_w)}%** of stops are correct as "
        f"published and **{round(100 * _near_w / _tot_w)}%** are within 200 m ({_n_rev} of {len(_sample)} sample stops reviewed)."
        if _tot_w and _min_n >= 10 else
        f"{_n_rev} of {len(_sample)} sample stops reviewed so far. The overall accuracy figure is given once every class "
        f"has at least 10 reviewed stops.")
qa += f"""
## 7. Manual review

Stops can be reviewed by hand in the map's review mode (`scripts/review_server.py`). Verdicts are kept in
`review/reviews.csv`; suggested fixes are applied only after a decision in `review/resolutions.csv`.

| | count |
|---|---:|
| review records | {len(_revs):,} |
| verified (✓) | {_vd.get("verified", 0):,} |
| suspect (⚠) | {_vd.get("suspect", 0):,} |
| suggested fixes (✎) | {_vd.get("suggest", 0):,} |
| still open (no decision) | {_open:,} |
| stops now `verified` | {_st.get("verified", 0):,} ({round(100 * _st.get("verified", 0) / max(len(S), 1), 1)}%) |
| stops now `corrected` | {_st.get("corrected", 0):,} |
| stops now `suspect` | {_st.get("suspect", 0):,} |

### Measured accuracy (random sample)

A fixed random sample of 50 stops per confidence class (`review/sample_{_rel()}.csv`) is checked by hand against
imagery / Street View. ✓ = within about 50 m of the real stop.

| class | in sample | reviewed | ✓ correct | within 200 m | moved by reviewer | median move (m) | suspect |
|---|---:|---:|---:|---:|---:|---:|---:|
""" + "\n".join(_rows) + f"""

{_acc}
"""

open(os.path.join(OUT, "README.md"), "w").write(readme)
open(os.path.join(OUT, "DATA_DICTIONARY.md"), "w").write(dd)
open(os.path.join(OUT, "QA_REPORT.md"), "w").write(qa)
print("docs written")
