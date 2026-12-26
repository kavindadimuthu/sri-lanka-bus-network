# Timetables: Phase 1 pilot report

**Status: pilot, local only (nothing live).** 2026-12-26. Part of [timetables.md](timetables.md); removed
together with it once the feature is built.

## What was tried

Three NTC timetables of different kinds, from NTC's normal-road Google Drive folder:

| Timetable | Kind | Route(s) | Effective | Trips |
|---|---|---|---|---|
| Kegalle - Colombo (with Warakapola and Galapitamada short trips) | text PDF | 001-001, 001-003, 001-004 | 2014-09-11 | 48 + 52 |
| Kandy - Colombo luxury, normal days | text PDF | 001 | 2025-04-06 | 58 + 58 |
| Kandy - Colombo luxury, special days | text PDF | 001 | 2026-02-13 | 79 + 79 |
| Matara - Colombo (route 2 and buses sharing it) | scanned, 2 pages | 002 | 2025-12-24 | 106 + 106 |

Total: **586 trips, 2,115 printed times**, 37,570 stop times after estimation.

## Format (sources/timetables/ntc/)

* `sources.csv`: one row per timetable: routes, service type, day type, effective date, date seen, printed
  length and section running times, file and source link.
* `points.csv`: timing point name -> dataset stop ID (13 points; 12 exact, Payagala approximate).
* `<source>__<from>-<to>.csv`: one per direction, laid out like the printed table: `trip, ends_at, note`,
  then one column per timing point. Times as printed (`0:15` after midnight is read as the next day).

A person or an AI agent can type a timetable straight from the PDF into this layout. Bus permit numbers,
registration numbers, depot names and NTC run labels are not kept.

## Checker and estimator (scripts/timetables.py)

Checks: every time valid; times increase along each trip; rows in departure order; trip under 12 h;
speed between timing points 12-60 km/h against the dataset's road distance; every point and route known.

Stop times: printed times are kept; where the source gives section running times (e.g. Colombo -
Nittambuwa 1:30, Nittambuwa - Kegalle 0:50, Kegalle - Kandy 1:40), those place the in-between points; the
remaining stops are spread by road distance and marked `estimated`. Short trips with only a departure get
their arrival from the section times (Colombo 16:10 -> Warakapola about 18:10).

Example (route 002, Colombo 5:30): printed at Colombo, Payagala, Aluthgama, Ambalangoda, Hikkaduwa,
Kumarakanda, Galle and Matara; estimated at the other 72 stops (Mount Lavinia 6:00, Kosgoda 7:58,
Gintota 9:22, ...).

## How accurately they can be read

* **Text PDFs:** extracted exactly by script (all 3 tables, 374 trips). The garbled Sinhala in the text
  layer does not matter: only times and a few place names are needed.
* **Scanned PDF (Matara):** cell-by-cell OCR read 1,381 times; 96% came out in a valid format.
  The table's regular pattern (most trips take the same time between points) flagged 125 cells in 94 rows;
  all 94 rows were read by eye and corrected. A random sample of 15 unflagged rows (93 times) matched the
  scan exactly. One labelling slip made during review was caught by the cross-check.
* After corrections, **all 586 trips pass every check**.

Effort: a text PDF takes minutes. A scan takes OCR plus reading the flagged rows by eye: roughly an hour
for a busy two-page table like Matara.

## What the timetables say about journey times

| Route | Printed length | Dataset length | Running time | Average speed |
|---|---|---|---|---|
| Kegalle - Colombo (normal) | 77.3 km | 80.3 km | 2 h 20 min | 33-34 km/h |
| Kandy - Colombo (luxury) | 116 km | 119.1 km | 4 h 00 min | 29-30 km/h |
| Matara - Colombo (normal) | 165.7 km | 171.2 km | 5 h 00-5 h 10 min | 33-34 km/h |

Dataset road lengths run 3-4% longer than NTC's printed lengths (consistent, not a problem). Average speeds
of 30-34 km/h are what Phase 2 will use to calibrate journey times for routes without a timetable.

## Findings that need a decision before Phase 2

1. **Day types.** Kandy luxury has different "normal day" and "special day" timetables (79 vs 58 trips each
   way). NTC's documents do not define "special day" (probably public holidays and festival periods).
   Suggestion: show normal days by default with a switch to special days, labelled, until a definition is
   found.
2. **Buses from other routes.** The route 2 table includes through buses from or to Matale, Polonnaruwa,
   Anuradhapura, Kirinda and Yatiyana, and buses joining at Maharagama, Nugegoda, Negombo or Katunayake.
   Suggestion: keep them on route 002 (that is where NTC lists them) with their note ("continues to
   Polonnaruwa").
3. **Operator.** The Matara table says which trips are SLTB and which are private. Not kept in the pilot.
   Suggestion: keep it (not personal; riders sometimes care).
4. **"SL" run labels** (SL C1, SL M2 ...) may mean semi-luxury, but the document does not say. Treated as
   normal for now.
5. **Old timetables.** Kegalle - Colombo is dated 2014. Shown with its date as decided.

## Files (not committed)

* `sources/timetables/ntc/`: `sources.csv`, `points.csv`, 8 timetable files
* `scripts/timetables.py`: checker and stop-time estimator
* this report
