# Independent check: route 122 (Colombo – Embilipitiya)

Route 122 was done by hand and with a separate method before the national dataset was built. It is kept as a
fixed reference for measuring the dataset's accuracy. It is not part of the published data.

| File | Contents |
|---|---|
| `stops_source.csv` | the 93 stops of route 122, transcribed by hand from the NTC fare PDF (Sinhala name, English reading, fare) |
| `stops_pilot.geojson` | stop positions found for that route in the pilot (Google Places/Geocoding along an OSRM road corridor, with manual checks) |
| `build_pilot.py` | the pilot script that produced `stops_pilot.geojson` from `stops_source.csv` |

## How it is used

- **Sinhala decoder check:** `stops_source.csv` names were compared with the decoder output for route 122, and the
  differences traced (one glyph mapping fixed: `’` = රැ).
- **Position check:** `scripts/write_docs.py` compares the dataset's route 122 stops with the map-matched pilot
  stops and reports the distances in `dataset/QA_REPORT.md` (release 2026.07.06-r1: median 70 m).

Do not regenerate these files for a new release: the point is that they stay fixed. Rerunning `build_pilot.py` needs
the local OSRM router and a Google key, and may give slightly different results as Google's data changes.
