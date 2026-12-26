# QA report

Built 2026-12-27.

## 1. Extraction and decoding

* 906 pages -> 630 routes (long routes span 2-4 pages and were joined), 62,614 route-stage rows.
* Fares checked against NTC's national fare tables (`sources/fare_tables/2026-07-06.csv`, stages 1-350, three service
  types; the table passes its own checks: complete, rising steadily, fixed ratios between service types).
* Stage numbering: 10 routes skip a stage number in the PDF itself
  (flagged `source_stage_gap_N`; nothing is missing from extraction).
* Fare misprints in the route PDF (corrected from the table, flagged `source_fare_corrected`): route 032-004/087 stage 299: printed Rs. 2,080, table Rs. 2,480 (route on PDF pages 303-305).
* Decoder check vs hand-read names (route 122, 93 names): all differences traced to the reader, PDF spelling or
  spacing; one glyph corrected (`’` = රැ). A second correction (`¡` = ඕ) came from rendering the font's glyphs
  next to the decoded text for every glyph with a low OCR agreement.
* Decoder vs Tesseract Sinhala OCR (all rows): rows 62614 mean sim 74.8 sim>=80: 41321 sim<50: 10943. OCR itself is noisy on this
  bold legacy font; the per-glyph agreement was used to find glyphs to inspect, all of which were then checked visually.

## 2. Stop positions

### Physical stops by method
| value | count | share |
|---|---:|---:|
| route_interpolated | 2,165 | 41.3% |
| google_place | 1,476 | 28.2% |
| osm_place | 417 | 8.0% |
| google_bus_stop | 385 | 7.3% |
| google_geocode | 157 | 3.0% |
| osm_bus_stop | 149 | 2.8% |
| osm_feature | 144 | 2.7% |
| osm_poi | 144 | 2.7% |
| route_extrapolated | 138 | 2.6% |
| osm_bus_station | 68 | 1.3% |

### Route-stage rows by method (weighted by use)
| value | count | share |
|---|---:|---:|
| google_place | 25,461 | 40.7% |
| route_interpolated | 16,145 | 25.8% |
| google_bus_stop | 6,474 | 10.3% |
| osm_place | 4,118 | 6.6% |
| osm_bus_stop | 3,158 | 5.0% |
| osm_feature | 2,342 | 3.7% |
| google_geocode | 1,829 | 2.9% |
| osm_poi | 1,565 | 2.5% |
| osm_bus_station | 1,335 | 2.1% |
| route_extrapolated | 187 | 0.3% |

### Confidence (route-stage rows)
| value | count | share |
|---|---:|---:|
| high | 31,784 | 50.8% |
| low | 18,588 | 29.7% |
| medium | 12,242 | 19.6% |

### Checks applied to every located stop
* **Route order** - stops of a route must appear in order along the road (Viterbi search).
* **Stage distance** - consecutive located stops must be a plausible distance apart for their stage gap; NTC
  stages are ~2 km of road (median 1.99 km/stage over all routes), so a stop whose
  along-road position deviates >1.2 km from what its neighbours predict is flagged `stage_distance_outlier`
  and its confidence lowered.
* **On the road** - every position is snapped onto the route's road; Google results more than 400 m (900 m for
  bus stands, schools, temples, hospitals) from the route's road were rejected.
* **Name match** - Sinhala or romanised name similarity >= 0.78 (Google) / 0.86 (OSM).
* **Cross-route agreement** - occurrences of a stop on different routes are merged only when they agree in position.
* **Pilot comparison** - route 122 (Colombo - Embilipitiya) was located independently first; see section 4.

## 3. Routes

* Road length median 175 km; km per stage median 1.99.
* Routes furthest from 2 km/stage (worth a look):

| route | origin - destination | km | stages | km/stage |
|---|---|---:|---:|---:|
| 609 | Avissawella - Dayigala | 6.06 | 6 | 1.009 |
| 449 | Horana - Karandana | 49.3 | 17 | 2.9 |
| 218-011-001 | Ihala Ellewewa - Dehiattakandiya | 14.79 | 11 | 1.344 |
| 018/727 | Colombo - Udupussellawa | 164.43 | 112 | 1.468 |
| 079/743-001 | Colombo - Udupussellawa | 180.09 | 120 | 1.501 |
| 218-011/283 | Yakkure - Dehiattakandiya | 17.1 | 11 | 1.554 |
| 311/310 | Nuwara Eliya - Bandarawela | 45.59 | 29 | 1.572 |
| 363-018 | Walasmulla - Weliara | 56.12 | 35 | 1.603 |
| 311-002 | Nuwara Eliya - Welimada | 25.67 | 16 | 1.604 |
| 218-003-002 | Mahiyanganaya - Ransalathenna | 96.9 | 60 | 1.615 |
| 013-004 | Hatton - Badulla | 102.06 | 63 | 1.62 |
| 022-006-003 | Kandy - Keselpotha | 93.98 | 58 | 1.62 |

* Routes with the lowest share of high-confidence stops:

| route | origin - destination | high-conf share | interpolated share |
|---|---|---:|---:|
| 168/002 | Oorubokka - Kella | 0.083 | 0.583 |
| 901/943 | Kalpitiya - Mannar | 0.086 | 0.753 |
| 363/001 | Middeniya - Welioya | 0.093 | 0.674 |
| 488 | Balangoda - Hatton | 0.103 | 0.641 |
| 004/827 | Kalpitiya - Mannar | 0.124 | 0.619 |
| 075-001 | Badulla - Ampara | 0.13 | 0.636 |
| 819-005/867 | Mullaitivu - Trincomalee | 0.134 | 0.627 |
| 083 | Vavuniya - Mannar | 0.146 | 0.488 |
| 088/816-001 | Trincomalee - Mullaitivu | 0.147 | 0.578 |
| 835-001 | Horowpathana - Trincomalee | 0.148 | 0.556 |
| 088-006 | Trincomalee - Mannar | 0.163 | 0.565 |
| 088/816-005 | Trincomalee - Nattankandal | 0.163 | 0.565 |

## Timetables

56 NTC timetables, 4,675 trips on 80 routes (001, 001-001, 001-002, 001-003, 001-004, 001/245, 002, 002-001, 002-003, 003, 003-001, 003-001/339, 003-004, 003/497, 004-003, 004-003/141, 004-007, 004-009/916/057, 004-011, 005, 006, 007, 008, 010, 011, 011-001, 015-001, 015-001-001, 015-007, 015-011, 015/087, 017, 017-001, 017-002, 017/006, 017/015-001-001, 017/048, 019-002, 022-002, 032-001, 032-004, 035-003, 041-002, 042-008, 043, 043/857, 049, 049-001, 049/866, 057, 060, 060-001, 067, 067-001, 079-001, 086, 087-002, 088, 088-002, 092-004, 092-005, 098-002, 098-006, 099, 099-010, 122/210, 122/210-001, 122/210-002, 122/210-005, 122/210/211, 122/467, 218-002, 315/001, 401, 458/001, 482, 493-001, 602, 662, 662-001); 4,517 of them in GTFS
(special-day trips are left out of GTFS because NTC does not say which dates they run). Every trip passes
`scripts/timetables.py`: times valid and increasing, rows in order, speed between timing points 12-60 km/h
against the dataset's road distance. Text PDFs were extracted by script; the scanned route 2 timetable was
read by OCR, every cell that broke the table's regular pattern was checked by eye, and a random sample of
unflagged rows matched the scan exactly.

## 4. Independent check (pilot route)

Route 122 (Colombo - Embilipitiya, 93 stops) was located first in a separate pilot (Google Places/Geocoding + manual checks). Against the 77 pilot stops that were map-matched there, this dataset's positions differ by a median of **69 m** (75th pct 223 m, 90th pct 684 m); 2 differ by more than 1 km.

Route-stop rows flagged `leg_distance_outlier` (road distance from the previous located stop implausible for the
stage gap): 47 of 62,614.

Route-stop rows flagged `far_from_neighbours` (a found stop farther, even in a straight line, from the found stops
around it than the fare stages allow; usually a different place with the same name): 0.

## 5. Known limitations

* `route_interpolated` stops (mostly km posts, culverts, small hamlets, estates) are estimates: they are on the
  correct road and in the correct order, but their position along the road can be off by up to roughly a stage
  (~2 km). Filter with `loc_confidence_class` for precise work.
* `osm_place` positions are village/town centres moved onto the road; for large places the actual stop can be a few
  hundred metres away.
* One stop per place: the PDF lists each route in one direction, so stops are not split by side of the road.
* The same stop name can be written differently on different pages (`name_si_source_variants`).
* Timetables exist for 80 of 630 routes; other journey times are estimates from road length at a
  speed fitted to the timetabled routes (slower for short routes, faster for long ones), so hill routes are
  probably shown faster than reality. Timetables are schedules: actual times vary, and older ones (the oldest
  is 2014-09-11) may be out of date; some carry
  no date at all.

## 6. Google Maps Platform usage (this month, all within the free tier)

| SKU | requests | free cap |
|---|---:|---:|
| directions | 11 | 10,000 |
| elevation | 210 | 10,000 |
| geocoding | 3,113 | 10,000 |
| nearby_search_pro | 2,566 | 5,000 |
| place_details_essentials | 5 | 10,000 |
| place_details_pro | 2,303 | 5,000 |
| places_textsearch_legacy | 3,874 | 5,000 |
| places_textsearch_pro | 2,752 | 5,000 |
| routes_essentials | 5 | 10,000 |

## 7. Manual review

Stops can be reviewed by hand in the map's review mode (`scripts/review_server.py`). Verdicts are kept in
`review/reviews.csv`; suggested fixes are applied only after a decision in `review/resolutions.csv`.

| | count |
|---|---:|
| review records | 0 |
| verified (✓) | 0 |
| suspect (⚠) | 0 |
| suggested fixes (✎) | 0 |
| still open (no decision) | 0 |
| stops now `verified` | 0 (0.0%) |
| stops now `corrected` | 0 |
| stops now `suspect` | 0 |

### Measured accuracy (random sample)

A fixed random sample of 50 stops per confidence class (`review/sample_2026.07.06-r2.csv`) is checked by hand against
imagery / Street View. ✓ = within about 50 m of the real stop.

| class | in sample | reviewed | ✓ correct | within 200 m | moved by reviewer | median move (m) | suspect |
|---|---:|---:|---:|---:|---:|---:|---:|
| high | 50 | 0 | 0 (0%) | 0 (0%) | 0 | - | 0 |
| medium | 50 | 0 | 0 (0%) | 0 (0%) | 0 | - | 0 |
| low | 50 | 0 | 0 (0%) | 0 (0%) | 0 | - | 0 |

0 of 150 sample stops reviewed so far. The overall accuracy figure is given once every class has at least 10 reviewed stops.
