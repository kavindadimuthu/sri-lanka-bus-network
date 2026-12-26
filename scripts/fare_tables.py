#!/usr/bin/env python3
"""NTC national fare tables (fare for N stages travelled, by service type).

Source: the three tables NTC publishes with each annual revision ("Normal", "Semi Luxury", "Luxury",
stages 1-350). Those PDFs have no text layer, so each revision is typed (by a person or an AI agent)
into one CSV:

    sources/fare_tables/<effective date>.csv     stage,normal,semi_luxury,luxury

The build reads the newest file whose date is not after the route PDF's fare date and refuses to run
if the checks below fail. Run this script by hand after typing a new table:

    .venv/bin/python scripts/fare_tables.py [path/to/table.csv]
"""
import csv, glob, os, statistics, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, "sources", "fare_tables")
SERVICES = ("normal", "semi_luxury", "luxury")
LABEL = {"normal": "Normal", "semi_luxury": "Semi-luxury", "luxury": "Luxury"}


def table_path(effective_date=None):
    files = sorted(glob.glob(os.path.join(DIR, "????-??-??.csv")))
    if effective_date:
        files = [f for f in files if os.path.basename(f)[:10] <= effective_date]
    if not files:
        raise SystemExit(f"no fare table in {DIR}" + (f" dated on or before {effective_date}" if effective_date else ""))
    return files[-1]


def load(path):
    """-> {stage: {service: fare}} with stage 0 = 0 for every service. Raises ValueError on a bad table."""
    errors, tab = [], {}
    with open(path, newline="") as f:
        rd = csv.DictReader(f)
        if rd.fieldnames != ["stage", *SERVICES]:
            raise ValueError(f"{path}: header must be stage,{','.join(SERVICES)} (got {rd.fieldnames})")
        for n, row in enumerate(rd, start=2):
            try:
                st = int(row["stage"])
                tab[st] = {s: float(row[s]) for s in SERVICES}
            except (TypeError, ValueError):
                errors.append(f"line {n}: not a number: {row}")
    if errors:
        raise ValueError("\n".join(errors))
    tab[0] = {s: 0.0 for s in SERVICES}
    return tab


def check(tab):
    """problems that point to a typing or reading mistake; [] when the table looks right."""
    out = []
    stages = sorted(tab)
    if stages != list(range(stages[-1] + 1)):
        missing = sorted(set(range(stages[-1] + 1)) - set(stages))
        out.append(f"missing stages: {missing[:20]}")
        return out
    top = stages[-1]
    for s in SERVICES:
        col = [tab[k][s] for k in stages]
        diffs = [col[k] - col[k - 1] for k in range(1, top + 1)]
        for k in range(1, top + 1):
            d = diffs[k - 1]
            if d <= 0:
                out.append(f"{s} stage {k}: Rs {col[k]:.2f} is not above stage {k - 1} (Rs {col[k - 1]:.2f})")
                continue
            if k < 8:       # the first stages rise in bigger, uneven steps
                continue
            near = diffs[max(7, k - 11):k - 1] + diffs[k:k + 10]
            med = statistics.median(near)
            # steps are nearly constant (e.g. Rs 7-9 normal): a misread digit stands out
            if abs(d - med) > max(2, med * 0.25):
                out.append(f"{s} stage {k}: step Rs {d:.2f} from stage {k - 1}, nearby steps are about Rs {med:.2f}")
        cents = [k for k in stages if round(col[k] * 100) % 100]
        if cents:
            out.append(f"{s}: fares with cents at stages {cents[:10]} (NTC fares are whole rupees)")
    # the service types are close to fixed multiples of the normal fare (semi-luxury: 1.5x, rounded)
    for s in SERVICES[1:]:
        ratios = [tab[k][s] / tab[k]["normal"] for k in stages if k >= 20]
        r = statistics.median(ratios)
        for k in stages[1:]:
            exp = tab[k]["normal"] * r
            if abs(tab[k][s] - exp) > max(3, exp * 0.04):
                out.append(f"{s} stage {k}: Rs {tab[k][s]:.2f}, about Rs {exp:.0f} expected ({r:.3f} x normal)")
    for k in stages[1:]:
        if not tab[k]["normal"] <= tab[k]["semi_luxury"] <= tab[k]["luxury"]:
            out.append(f"stage {k}: expected normal <= semi-luxury <= luxury, got {[tab[k][s] for s in SERVICES]}")
    return out


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else table_path()
    tab = load(path)
    probs = check(tab)
    top = max(tab)
    print(f"{os.path.relpath(path, ROOT)}: stages 1-{top}")
    for s in SERVICES:
        print(f"  {LABEL[s]:<12} Rs {tab[1][s]:>7,.0f} (1 stage) to Rs {tab[top][s]:>8,.0f} ({top} stages)")
    if probs:
        print(f"{len(probs)} problem(s):")
        for p in probs:
            print("  -", p)
        sys.exit(1)
    print("checks passed")


if __name__ == "__main__":
    main()
