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
| loc_checks | text | checks passed: on_route_road / off_road_snapped, route_order_ok, stage_distance_ok / stage_distance_outlier, multi_route_agree |
| loc_review | text | `auto` (no manual review yet) |
| loc_updated | date | build date |
| name_si_source_variants | text | the exact spellings found in the PDF (pipe-separated) |
| route_ids | text | routes serving the stop (semicolon-separated) |

### loc_method values

| value | meaning |
|---|---|
| osm_bus_station | matched to an OpenStreetMap bus station with the same name |
| osm_bus_stop | matched to an OpenStreetMap bus stop with the same name |
| osm_feature | matched to a named OSM junction / bridge / railway station |
| osm_poi | matched to a named OSM school, temple, hospital, police station, etc. |
| osm_place | matched to an OSM place (town/village/hamlet) and moved onto the route's road |
| google_place | matched to a Google Maps place (Places Text Search) on the route's road |
| google_geocode | matched to a Google Geocoding result (locality) on the route's road |
| route_interpolated | not found on any map; placed on the route's road between the nearest located stops, by fare stage |
| route_extrapolated | not found; beyond the last located stop of its route - position is a rough estimate |
| unlocated | no position (route had too few located stops) |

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
| flags | `source_stage_gap_N` (PDF skips N stage numbers before this row), `leg_distance_outlier` |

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
| full_fare_lkr | fare origin -> destination |
| length_km | road length through the located stops |
| km_per_stage | length_km / max_stage (typically ~2.0) |
| provinces, districts, n_provinces, n_districts | areas traversed, in route order |
| share_high_conf, share_located_from_source, share_interpolated | quality of the route's stop positions |
| source_pages | PDF page numbers |
| fare_effective_date | 2026-07-06 |

## fare_scale.csv

| field | description |
|---|---|
| stages_travelled | number of fare stages between boarding and alighting |
| fare_lkr | normal fare (LKR) |
