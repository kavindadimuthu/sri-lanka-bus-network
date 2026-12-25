# Changelog

Versions are `<NTC fare table effective date>-r<revision>`: the date is the fare edition the data comes
from, `rN` counts corrections and rebuilds of that edition. A new NTC fare table starts again at `r1`.

Stop IDs (`LKnnnnn`) are permanent: they are kept in `registry/stop_ids.csv` and are never reused. Each
entry below lists how many stop IDs were added, retired or renamed (from `work/stop_id_changes.json`).

## 2026.07.06-r1 (2026-12-25)

First release.

- Source: NTC "Normal Fares (Effect from 2026-07-06)", 906 pages.
- 630 routes (80 base, 297 variants, 253 combined), 62,614 route-stop rows, 5,283 stops.
- Stop location confidence: 1,574 high, 1,138 medium, 2,571 low (estimated on the road between found stops).
- Route 122 checked against an independent hand-located pilot: median difference 70 m.
- Stop IDs: 5,283 new (LK00001-LK05283), registry created.
