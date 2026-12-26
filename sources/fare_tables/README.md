# NTC national fare tables

One CSV per fare revision, named by its effective date: `YYYY-MM-DD.csv`.

```
stage,normal,semi_luxury,luxury
1,34.00,51.00,66.00
...
350,2902.00,4353.00,5571.00
```

`stage` is the number of fare stages travelled. Fares are in rupees (LKR). The build uses the newest table dated
on or before the route PDF's fare date (`FARE_DATE` in `scripts/build_dataset.py`).

## Current table

`2026-07-06.csv`: from NTC's annual revision effective 2026-07-06 (from midnight on 5 July). Three PDFs, two
pages each, Sinhala, stages 1-350:

* `Normal Sinhala 350.pdf` (සාමාන්‍ය සේවා ගාස්තු වක්‍රය)
* `Semi Luxury Sinhala 350.pdf`
* `Luxury Sinhala 350.pdf`

Each page shows the stage, the previous fare and the new fare; only the new fare is kept. The PDFs have no
text layer, so the values were read with OCR (two independent passes), every disagreement and every
check failure was looked up on the page, and the normal column was compared with the 302 stage fares printed
in the route PDF (one misprint found there: stage 299 printed as Rs 2,080, table Rs 2,480).

## Adding a new revision (once a year)

1. Type the new tables into `sources/fare_tables/<effective date>.csv` (by hand or with an AI agent reading the
   PDFs). Keep the header above, one row per stage, fares with two decimals.
2. Check it:

   ```
   .venv/bin/python scripts/fare_tables.py sources/fare_tables/<effective date>.csv
   ```

   It checks that every stage is present, each column rises in steady steps, the service types keep their
   usual ratio, and normal <= semi-luxury <= luxury. A misread digit almost always breaks one of these. Fix
   what it reports by looking at the PDF, then spot-check a few rows by eye.
3. Set `FARE_DATE` in `scripts/build_dataset.py` to the new date (with the new route PDF) and run the
   pipeline. The build refuses a table that fails the checks, compares every fare printed in the route PDF
   with the normal column and lists mismatches in `dataset/QA_REPORT.md`. A mismatch is either a misprint in
   the route PDF (the table wins, the row is flagged `source_fare_corrected`) or a typo in the CSV: check
   the PDF to decide.
