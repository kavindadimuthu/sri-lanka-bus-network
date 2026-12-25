# Changelog

Versions are `<NTC fare table effective date>-r<revision>`: the date is the fare edition the data comes
from, `rN` counts corrections and rebuilds of that edition. A new NTC fare table starts again at `r1`.

Stop IDs (`LKnnnnn`) are permanent: they are kept in `registry/stop_ids.csv` and are never reused. Each
entry below lists how many stop IDs were added, retired or renamed (from `work/stop_id_changes.json`).

## Unreleased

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
