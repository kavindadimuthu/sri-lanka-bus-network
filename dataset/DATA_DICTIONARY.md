# Data dictionary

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
| osm_bus_station | matched to an OpenStreetMap bus station with the same name |
| osm_bus_stop | matched to an OpenStreetMap bus stop with the same name |
| osm_feature | matched to a named OSM junction / bridge / railway station |
| osm_poi | matched to a named OSM school, temple, hospital, police station, etc. |
| osm_place | matched to an OSM place (town/village/hamlet) and moved onto the route's road |
| google_bus_stop | matched to a Google Maps bus-stop pin with the same name (from saved Places results) |
| google_place | matched to a Google Maps place (Places Text Search) on the route's road |
| google_geocode | matched to a Google Geocoding result (locality) on the route's road; area-centre or road answers are not used for named facilities |
| route_interpolated | not found on any map; placed on the route's road between the nearest located stops, by fare stage |
| route_extrapolated | not found; beyond the last located stop of its route - position is a rough estimate |
| unlocated | no position (route had too few located stops) |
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
