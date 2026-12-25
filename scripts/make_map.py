#!/usr/bin/env python3
"""Interactive network map -> dataset/network_map.html  (page code: scripts/map_app.html)

Mobile-first map with route/stop lists, route families, corridor view, stage-chain colours, distance chart,
satellite imagery, a quality tab and - when served by scripts/review_server.py - review mode (priority list,
random sample, verdicts saved to review/reviews.csv).
"""
import csv, json, os, sys, random
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, WORK, hav
from shapely.geometry import LineString
import review_lib as RL
from stop_ids import release_label

VERSION = release_label()
D = json.load(open(os.path.join(WORK, "dataset_build.json")))
stops = [s for s in D["stops"] if s["lat"] is not None]
routes = {r["route_id"]: r for r in D["routes"]}
rs = D["route_stops"]
PROV = D.get("provenance", {})
CLS = {"high": 2, "medium": 1, "low": 0}
RSTAT = {"auto": 0, "verified": 1, "suspect": 2, "corrected": 3}
KM_PER_STAGE = 2.0


def r1(v, n=1):
    return None if v is None else round(v, n)


# ---- stops (column order = I{} in map_app.html)
S = []
for s in stops:
    S.append([s["stop_id"], round(s["lat"], 5), round(s["lon"], 5), s["name_si"], s["name_en"],
              CLS.get(s["loc_confidence_class"], 0), s["loc_method"], s["n_routes"],
              (s.get("district") or "").replace(" District", ""), s["stop_type"],
              r1(s["loc_confidence"], 2), s.get("name_ta") or "", s.get("ds_division") or "",
              s.get("gn_division") or "", r1(s.get("loc_offset_road_m"), 0), s.get("loc_checks") or "",
              s.get("loc_source_name") or "", r1(s.get("elevation_m"), 0), s["route_ids"],
              1 if s.get("is_terminal") else 0, (s.get("province") or "").replace(" Province", ""),
              RSTAT.get(s.get("review_status") or "auto", 0), s.get("last_reviewed") or ""])
cls_of = {s[0]: s[5] for s in S}
pos_of = {s[0]: (s[1], s[2]) for s in S}

# ---- route stops with stage-chain fit (does the distance to the previous stop fit the fare stages?)
seq = defaultdict(list)
for x in sorted(rs, key=lambda x: (x["route_id"], x["stage"])):
    seq[x["route_id"]].append(x)
SEQ = {}
for c, rows in seq.items():
    out = []
    for k, x in enumerate(rows):
        fit = -1
        if k:
            p = rows[k - 1]
            gap = x["stage"] - p["stage"]
            if x["cum_km"] is not None and p["cum_km"] is not None:
                d = x["cum_km"] - p["cum_km"]
            elif x["stop_id"] in pos_of and p["stop_id"] in pos_of:
                d = hav(pos_of[x["stop_id"]], pos_of[p["stop_id"]]) / 1000 * 1.3
            else:
                d = None
            if d is not None and gap > 0:
                ratio = d / (KM_PER_STAGE * gap)
                fit = 0 if 0.45 <= ratio <= 1.8 else 1 if 0.25 <= ratio <= 2.6 else 2
        out.append([x["stage"], x["stop_id"], x["fare_lkr"], r1(x["cum_km"]), r1(x["leg_km"], 2), x["flags"], fit,
                    RSTAT.get(x.get("review_status") or "auto", 0)])
    SEQ[c] = out

# ---- routes
R = {}
for c, r in routes.items():
    pts = D["shapes"].get(c)
    g = []
    if pts:
        ls = LineString([(p[1], p[0]) for p in pts]).simplify(0.00012)
        g = [[round(y, 5), round(x, 5)] for x, y in ls.coords]
    rows = SEQ.get(c, [])
    cnt = Counter(cls_of.get(row[1], 0) for row in rows)
    n = max(len(rows), 1)
    nflag = sum(1 for row in rows if "leg_distance_outlier" in row[5])
    nbad = sum(1 for row in rows if row[6] == 2)
    kps = r["km_per_stage"]
    issues = []
    if kps and not (1.5 <= kps <= 2.6):
        issues.append(f"{kps:.2f} km per stage (expected ~2.0)")
    if cnt[0] / n > 0.5:
        issues.append(f"{round(100 * cnt[0] / n)}% of stops estimated")
    if nflag:
        issues.append(f"{nflag} stop distance outlier{'s' if nflag > 1 else ''}")
    if r["source_stage_gaps"]:
        issues.append("source PDF skips a stage")
    score = cnt[0] / n * 2 + (abs((kps or 2.0) - 2.0)) * 2 + nflag * 0.3 + nbad * 0.15 + r["source_stage_gaps"] * 0.2
    R[c] = {"g": g, "o": r["origin_en"], "d": r["destination_en"], "os": r["origin_si"], "ds": r["destination_si"],
            "v": r.get("via_en") or "", "vs": r.get("via_si") or "", "t": r["route_type"], "fam": r["route_base"],
            "km": r1(r["length_km"]), "f": r["full_fare_lkr"], "n": r["n_stops_listed"], "ms": r["max_stage"],
            "kps": kps, "q": [round(cnt[2] / n, 3), round(cnt[1] / n, 3), round(cnt[0] / n, 3)],
            "pr": r["provinces"].replace(" Province", "").replace(";", ", "),
            "dt": r["districts"].replace(" District", "").replace(";", ", "),
            "p": r["source_pages"], "iss": issues, "sc": round(score, 3), "nb": nbad,
            "rv": RSTAT.get(r.get("review_status") or "auto", 0)}

# ---- corridors: stop-to-stop links, strength = number of route families using them
edge_fams = defaultdict(set)
for c, rows in SEQ.items():
    fam = R[c]["fam"]
    for k in range(1, len(rows)):
        a, b = rows[k - 1][1], rows[k][1]
        if a != b and a in pos_of and b in pos_of:
            edge_fams[tuple(sorted((a, b)))].add(fam)
EDGES = [[a, b, len(f)] for (a, b), f in edge_fams.items() if len(f) >= 2]

# ---- review priority list: [target_type, target_id, why, score]
q = {}


def add(tt, tid, why, score):
    k = (tt, tid)
    if k in q:
        q[k][2].append(why)
        q[k][3] = max(q[k][3], score)
    else:
        q[k] = [tt, tid, [why], score]


for c, rows in SEQ.items():
    for row in rows:
        if "far_from_neighbours" in row[5]:
            add("route_stop", f"{c}|{row[0]}", "too far from the stops around it, even in a straight line (same-name place?)", 110)
        if "leg_distance_outlier" in row[5]:
            add("route_stop", f"{c}|{row[0]}", "distance from the previous stop does not fit the fare stages", 100)
for sd in PROV.get("stop_decisions", []):
    d = sd.get("nearest_same_name_dist_m")
    if d is not None and d < 1000:
        add("stop", sd["stop_id"], f"same name as {sd['nearest_same_name_stop']} only {d} m away (duplicate?)", 90 - d / 100)
for c in R:
    if R[c]["kps"] and not (1.5 <= R[c]["kps"] <= 2.6):
        add("route", c, f"{R[c]['kps']:.2f} km per fare stage (expected about 2.0)", 85)
for s in stops:
    if "stage_distance_outlier" in (s.get("loc_checks") or ""):
        add("stop", s["stop_id"], "position does not fit its fare stage on at least one route", 55)
    if s["loc_confidence_class"] == "low" and s["n_routes"] >= 5:
        add("stop", s["stop_id"], f"estimated position on a busy stop ({s['n_routes']} routes)", 30 + min(s["n_routes"], 20))
for x in PROV.get("route_stop_decisions", []):
    if x.get("n_rejected") and x["decision"] != "matched":
        add("route_stop", f"{x['route_id']}|{x['stage']}", f"{x['n_rejected']} candidate(s) refused, then estimated", 60)
    elif x["decision"] == "borrowed_from_other_route":
        add("route_stop", f"{x['route_id']}|{x['stage']}", f"position borrowed from route {x['borrowed_from'].split('|')[0]}", 35)
QUEUE = sorted(([a, b, "; ".join(w), round(sc, 1)] for a, b, w, sc in q.values()), key=lambda r: -r[3])

# ---- random sample for measuring accuracy: fixed per version, 50 per confidence class (review/sample_<version>.csv)
SAMPLE_PATH = os.path.join(RL.REVIEW_DIR, f"sample_{VERSION}.csv")
if os.path.exists(SAMPLE_PATH):
    SAMPLE = [r["stop_id"] for r in csv.DictReader(open(SAMPLE_PATH, encoding="utf-8"))]
else:
    rnd = random.Random(f"sample-{VERSION}")
    pairs = []
    for cls in ("high", "medium", "low"):
        pool = sorted(s["stop_id"] for s in stops if s["loc_confidence_class"] == cls)
        pairs += [(sid, cls) for sid in rnd.sample(pool, min(50, len(pool)))]
    os.makedirs(RL.REVIEW_DIR, exist_ok=True)
    with open(SAMPLE_PATH, "w", encoding="utf-8") as f:
        f.write("stop_id,confidence_class\n" + "".join(f"{a},{b}\n" for a, b in pairs))
    SAMPLE = [a for a, _ in pairs]

# ---- dataset-level QA summary
by_dist = defaultdict(lambda: [0, 0, 0])
for s in S:
    by_dist[s[8] or "?"][s[5]] += 1
QA = {
    "rows": len(rs),
    "rowcls": [sum(1 for x in rs if cls_of.get(x["stop_id"]) == k) for k in (2, 1, 0)],
    "stopcls": [sum(1 for s in S if s[5] == k) for k in (2, 1, 0)],
    "methods": Counter(s[6] for s in S).most_common(),
    "dist": sorted(([d] + v for d, v in by_dist.items()), key=lambda x: -(x[3] / max(sum(x[1:]), 1))),
    "flags": [[x["route_id"], x["stage"], x["stop_id"], x["leg_km"]] for x in rs if "leg_distance_outlier" in x["flags"]],
}

DATA = {"S": S, "R": R, "SEQ": SEQ, "QA": QA, "EDGES": EDGES, "QUEUE": QUEUE, "SAMPLE": SAMPLE, "VERSION": VERSION,
        "TYPES": sorted({s["stop_type"] for s in stops}), "REASONS": RL.REASONS}
blob = json.dumps(DATA, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
tpl = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "map_app.html"), encoding="utf-8").read()
out = tpl.replace("__DATA__", blob)
open(os.path.join(ROOT, "dataset", "network_map.html"), "w", encoding="utf-8").write(out)
print("map", round(len(out) / 1e6, 1), "MB", "| queue", len(QUEUE), "| corridor links", len(EDGES), "| sample", len(SAMPLE))
