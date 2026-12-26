# Changelog

Versions are `<NTC fare table effective date>-r<revision>`: the date is the fare edition the data comes
from, `rN` counts corrections and rebuilds of that edition. A new NTC fare table starts again at `r1`.

Stop IDs (`LKnnnnn`) are permanent: they are kept in `registry/stop_ids.csv` and are never reused. Each
entry below lists how many stop IDs were added, retired or renamed (from `work/stop_id_changes.json`).

## Unreleased

- Timetables: NTC's published timetables (timetable page on ntc.gov.lk, normal-road folder), read into
  `sources/timetables/ntc/`: 63 timetables, 5,102 trips on 94 routes, with service type (normal /
  semi-luxury / luxury), operator (SLTB / private) and the trip's own route number where printed. Text-layer
  PDFs were extracted by script; scans were read by OCR with every pattern-breaking cell re-read or checked by
  eye, a few typed by hand. Not used: operator timecards, older copies superseded by newer ones, a 2013 panel
  heavily marked by hand, a list of long-distance Jaffna services on routes not in the dataset, and a bundle of
  2012 timetables (to add later). First routes in phase 2: Colombo - Kegalle (with the Warakapola and
  Galapitamada short trips), Kandy - Colombo luxury (normal and special days) and Matara - Colombo, typed into
  `sources/timetables/ntc/` and checked by `scripts/timetables.py` (new pipeline stage `timetables`). New files
  `timetable_sources.csv`, `trips.csv` (586 trips) and `trip_times.csv` (times at every stop: printed, from the
  timetable's section running times, or estimated by road distance). GTFS gets `trips.txt`, `stop_times.txt`,
  `calendar.txt` and `feed_info.txt` for these routes (special-day trips left out: NTC does not say which days
  they are). `routes.csv` gets `journey_min` and `journey_min_source`: from the timetable where there is one,
  otherwise estimated from road length at a speed that rises with route length (fitted to the timetabled
  routes: about 28 km/h at 30 km, 37 km/h at 300 km). Trips in `trip_times.csv` are keyed by `trip_no`.

## 2026.07.06-r2 (2026-12-26)

Same NTC fare edition (2026-07-06), rebuilt with better stop positions and fares for three service types.
Stops 5,283 -> 5,243; high-confidence stops 1,574 -> 1,755, low 2,571 -> 2,488. Stop IDs since r1: 112 new,
152 retired, 3 renamed (`first_release` / `last_release` in `registry/stop_ids.csv`; 19 IDs that were created and
retired again between the two releases were never published and have both fields empty).

- Manual review: the map gets a review mode (`scripts/review_server.py`) with a priority list, a fixed random sample of
  150 stops and four verdicts (verified, suspect, suggested fix, skip) for stops, route stops and routes. Verdicts go to
  `review/reviews.csv`; decisions to `review/resolutions.csv` (`scripts/review_resolve.py`); `scripts/review_triage.py`
  prepares open items with automatic checks.
- The build applies accepted fixes (positions, names, type, merge / separate stops), marks verifications stale when the
  data changes, and adds `review_status` (stops, route stops, routes) and `last_reviewed` (stops). The QA report gets a
  manual-review section with accuracy measured on the random sample.
- Map: route families, corridor view, stage-chain colours, distance chart per route, satellite imagery, "why is it
  here?" from the decision log; links to combined routes (route numbers with `/`) fixed.
- Routes no longer use expressways. The local router allowed them, so where several stops in a row could not be
  found, road paths and the stops estimated on them ran on E01/E06 near Andarawewa, Mattala and Hambantota
  (29 routes, 30 stops). The router now excludes expressways; B658 Padawkema-Udamattala-Andarawewa Road and the
  Golden Gate Kalyani bridge, which OSM tags as motorway but are ordinary toll-free roads, stay usable
  (`scripts/osm_routing_overrides.py`, new pipeline stage `router`). 35 routes changed (route 098 family about 19 km
  shorter, now about 2.0 km per fare stage); stops 5,283 -> 5,266. Stop IDs: 44 new, 61 retired (60 of them stops
  estimated on the expressway, mostly in Hambantota District), 1 renamed.
- Route 032-008 (Colombo - Kirinda) ended at Kirinda near Puhulwella (Matara District) instead of Kirinda near
  Tissamaharama. The terminal bus-stand search grouped first/last stops by name across the country, searched once and
  gave the result to every route with that name. It now groups by name and place (occurrences more than 20 km apart
  are separate towns) and gives a result only to routes it is near. 032-008 gets its own Kirinda stop (LK05330) and
  its tail now runs Hambantota - Bundala - Kirinda (303 km, 2.20 km per stage; was 332 km, 2.41). Stop IDs: 12 new,
  16 retired, all on 032-008. One Google call.
- New check: a found stop farther, in a straight line, from the found stops around it than the fare stages allow
  (1.3x and 8 km) is flagged `far_from_neighbours` on the route stop and `neighbour_distance_outlier` on the stop,
  goes to the top of the map's review list and is listed in the QA report. Current data: none.
- Stops use Google's own bus-stop pins. Earlier passes only looked at Google's place lists for stops that were still
  unplaced, so a weak early answer blocked the real bus stop (route 032-008: "Hambanthota Ds Office" and "Maha Lewaya
  Office" pins were in saved results, but the stops sat on Hambantota town centre and on a guesthouse called "A2").
  New step `scripts/locate_pins.py` (no Google calls) matches stops against 7,324 bus-stop pins from saved responses,
  with NTC abbreviations expanded (ප්‍රා:ලේ = DS Office, ගො:ජ:සේ = Agrarian Services) and spelling/spacing folded;
  new method `google_bus_stop` (6,474 route-stop rows). Geocoding answers that are only an area centre, a road or an
  address match are no longer used for named facilities (933 refused, logged as `weak_geocode`). Named bus stands are
  never treated as detours. Tamil names are also taken from the stop's OSM match when the position comes from Google.
  Result: high-confidence route stops 47.8% -> 53.0%, estimated 16,145 (was 17,160), stops 5,262 -> 5,243, Tamil names
  192 -> 247; stop IDs: 72 new, 91 retired, 3 renamed. Google: 352 Place Details (Tamil names of new pins), 40
  elevation.
- Fares come from NTC's national fare tables for three service types (normal, semi-luxury, luxury; stages 1-350),
  typed into `sources/fare_tables/2026-07-06.csv` and checked by `scripts/fare_tables.py` (complete, steady steps,
  usual ratios between service types). The build refuses a table that fails the checks and compares every fare in
  the route PDF with the normal column. One misprint found: route 032-004/087 prints Rs 2,080 at stage 299, the
  table says Rs 2,480 (now corrected, flagged `source_fare_corrected`). `fare_scale.csv` gets
  `fare_semi_luxury_lkr` and `fare_luxury_lkr` and now covers stages 0-350 (was 0-302); `routes.csv` gets
  `full_fare_semi_luxury_lkr` and `full_fare_luxury_lkr`. The source does not say which routes run semi-luxury or
  luxury buses.

## 2026.07.06-r1 (2026-12-25)

First release.

- Source: NTC "Normal Fares (Effect from 2026-07-06)", 906 pages.
- 630 routes (80 base, 297 variants, 253 combined), 62,614 route-stop rows, 5,283 stops.
- Stop location confidence: 1,574 high, 1,138 medium, 2,571 low (estimated on the road between found stops).
- Route 122 checked against an independent hand-located pilot: median difference 70 m.
- Stop IDs: 5,283 new (LK00001-LK05283), registry created.
- Decision log in `dataset/provenance/`: for every route stop the accepted candidate and the search that found it,
  refused candidates with reasons, borrowed positions, estimate neighbours and the stop it was merged into; per stop
  the position source, English name source and nearest same-name stop kept separate; every merge link; per route
  the pages joined and how the shape was drawn. Google search text for this release is rebuilt from the saved search
  groups (the scripts now save it at search time).
