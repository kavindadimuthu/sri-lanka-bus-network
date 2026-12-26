#!/usr/bin/env python3
"""Bus timetables (NTC first): load, check, and estimate times at every stop.

Input (sources/timetables/ntc/, see docs/design/timetables.md):
  sources.csv                      one row per timetable document
  points.csv                       timing point name -> dataset stop_id
  <source_id>__<from>-<to>.csv     one per direction, laid out like the printed table:
                                   trip, ends_at, note, [operator], [service], [route], then one column
                                   per timing point
                                   (H:MM, blank = no time)

Times after midnight are written as printed (0:15); along a trip they are read as the next day.

  .venv/bin/python scripts/timetables.py            check every timetable, print a report
  .venv/bin/python scripts/timetables.py --json F   also write trips with estimated stop times to F
  .venv/bin/python scripts/timetables.py --write    write dataset files, GTFS trips and journey times
                                                    (pipeline stage "timetables", after "export")
"""
import csv, glob, json, math, os, re, statistics, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TT = os.path.join(ROOT, "sources", "timetables", "ntc")
DS = os.path.join(ROOT, "dataset")
TIME = re.compile(r"^(\d{1,2}):(\d{2})$")
MIN_KMH, MAX_KMH = 12, 60          # plausible average speed between timing points (normal roads)
META_COLS = ("trip", "ends_at", "note", "operator", "service", "route")


def norm_route(s):
    """printed route number -> dataset route id: '122/210-5' -> '122/210-005', '3-1' -> '003-001', '03' -> '003'"""
    parts = []
    for seg in s.strip().split("/"):
        nums = [x for x in re.split(r"[-\s]+", seg) if x]
        if not nums or not all(x.isdigit() for x in nums):
            return ""
        parts.append("-".join(f"{int(x):03d}" for x in nums))
    return "/".join(parts)
GTFS_END = "20281231"              # NTC timetables run until replaced; GTFS needs an end date


def minutes(s):
    m = TIME.match(s.strip())
    if not m or int(m[2]) > 59 or int(m[1]) > 23:
        raise ValueError(f"bad time {s!r}")
    return int(m[1]) * 60 + int(m[2])


def hhmm(m):
    return f"{m // 60}:{m % 60:02d}"      # may exceed 24:00 for after-midnight times, as in GTFS


def load_dataset():
    seq = {}
    for r in csv.DictReader(open(os.path.join(DS, "route_stops.csv"))):
        seq.setdefault(r["route_id"], []).append((r["stop_id"], float(r["cum_km"]) if r["cum_km"] else None, r["name_en"], r["stage"]))
    return seq


def parse_running_times(s):
    """'A-B 1:30; B-C 0:50' -> [(A, B, minutes)]"""
    out = []
    for part in filter(None, (p.strip() for p in (s or "").split(";"))):
        pair, t = part.rsplit(" ", 1)
        a, b = pair.split("-", 1)
        h, m = t.split(":")
        out.append((a.strip(), b.strip(), int(h) * 60 + int(m)))
    return out


def load():
    sources = {r["source_id"]: r for r in csv.DictReader(open(os.path.join(TT, "sources.csv")))}
    points = {r["point"]: r for r in csv.DictReader(open(os.path.join(TT, "points.csv")))}
    tables = []
    for path in sorted(glob.glob(os.path.join(TT, "*__*.csv"))):
        sid, direction = os.path.basename(path)[:-4].split("__")
        rd = csv.DictReader(open(path))
        cols = [c for c in rd.fieldnames if c not in META_COLS]
        tables.append({"source": sid, "direction": direction, "points": cols, "rows": list(rd), "file": os.path.basename(path)})
    return sources, points, tables


def km_along(seq, a, b):
    """road km between two stops along one route's stop list, or None"""
    pos = {}
    for i, (sid, km, *_) in enumerate(seq):
        pos.setdefault(sid, (i, km))
    if a not in pos or b not in pos or pos[a][1] is None or pos[b][1] is None:
        return None
    return abs(pos[b][1] - pos[a][1])


def route_for(seqs, route_ids, stop_ids):
    """the source's route whose stop list contains all these stops (shortest such route).
    stop_ids: one id, or a list of alternatives (the same town can be a different stop on different routes)"""
    def has(sset, s):
        return any(a in sset for a in (s if isinstance(s, list) else [s]))
    ok = [r for r in route_ids if r in seqs and all(has({x[0] for x in seqs[r]}, s) for s in stop_ids)]
    return min(ok, key=lambda r: len(seqs[r])) if ok else None


def check_and_estimate():
    seqs = load_dataset()
    sources, points, tables = load()
    problems, trips = [], []
    for t in tables:
        src = sources.get(t["source"])
        where = t["file"]
        if not src:
            problems.append(f"{where}: no row in sources.csv for {t['source']}"); continue
        route_ids = src["route_ids"].split(";")
        for p in t["points"]:
            if p not in points:
                problems.append(f"{where}: timing point {p!r} missing from points.csv")
        profile = parse_running_times(src["running_times"])
        # per-timetable allowances, e.g. "max_kmh=75" where NTC itself prints a section faster than usual
        opts = dict(kv.split("=", 1) for kv in (src.get("checks") or "").split(";") if "=" in kv)
        max_kmh = float(opts.get("max_kmh", MAX_KMH))
        min_kmh = float(opts.get("min_kmh", MIN_KMH))
        prev_dep = None
        for row in t["rows"]:
            tag = f"{where} trip {row['trip']}"
            raw = [(p, row[p].strip()) for p in t["points"] if row.get(p, "").strip()]
            if not raw:
                problems.append(f"{tag}: no times"); continue
            try:
                ts = [(p, minutes(v)) for p, v in raw]
            except ValueError as e:
                problems.append(f"{tag}: {e}"); continue
            # unwrap midnight: a time earlier than the one before is the next day
            day, last, timed = 0, None, []
            for p, m in ts:
                if last is not None and m + day < last:
                    day += 1440
                timed.append((p, m + day)); last = m + day
            if timed[-1][1] - timed[0][1] > 12 * 60:
                problems.append(f"{tag}: trip lasts {hhmm(timed[-1][1] - timed[0][1])} (more than 12 h: check the times)")
            # rows are in departure order at the first column (trips starting elsewhere have no time there)
            if timed[0][0] == t["points"][0]:
                if prev_dep is not None and timed[0][1] < prev_dep - 30 and timed[0][1] + 1440 - prev_dep > 6 * 60:
                    problems.append(f"{tag}: departs {hhmm(timed[0][1])}, before the trip above it ({hhmm(prev_dep)})")
                prev_dep = timed[0][1]
            end_point = row["ends_at"].strip() or timed[-1][0]   # blank = the last point with a time
            if end_point not in points:
                problems.append(f"{tag}: ends_at {end_point!r} missing from points.csv"); continue
            alts = lambda p: points[p]["stop_id"].split("|")
            stops = [alts(p) for p, _ in timed] + [alts(end_point)]
            own = norm_route(row.get("route", "") or "")
            rid = route_for(seqs, [own], stops) if own else None   # the trip's own route number, where printed
            rid = rid or route_for(seqs, route_ids, stops)
            if not rid:
                problems.append(f"{tag}: no route among {route_ids} has all of {[p for p, _ in timed] + [end_point]}"); continue
            seq = seqs[rid]
            on_route = {x[0] for x in seq}
            # this trip's stop for each timing point (the alternative that lies on its route)
            pts = {p: {"stop_id": next((a for a in alts(p) if a in on_route), alts(p)[0])} for p in points}
            # speed between consecutive timing points
            for (p1, m1), (p2, m2) in zip(timed, timed[1:]):
                km = km_along(seq, pts[p1]["stop_id"], pts[p2]["stop_id"])
                if km is None or m2 <= m1:
                    if m2 <= m1:
                        problems.append(f"{tag}: {p2} {hhmm(m2)} is not after {p1} {hhmm(m1)}")
                    continue
                kmh = km / ((m2 - m1) / 60)
                if not min_kmh <= kmh <= max_kmh:
                    problems.append(f"{tag}: {p1} -> {p2} {km:.1f} km in {m2 - m1} min = {kmh:.0f} km/h")
            trips.append({"source": t["source"], "direction": t["direction"], "trip": row["trip"], "route_id": rid,
                          "service": row.get("service", "").strip() or src["service"], "days": src["days"], "timed": timed, "ends_at": end_point,
                          "note": row.get("note", ""), "operator": row.get("operator", ""), "profile": profile, "pts": pts})
    return sources, points, seqs, trips, problems


def estimate_stop_times(trip, points, seqs):
    """time at every stop of the trip's route between its first and last known point.
    Anchors: the printed times; where the source gives running times between named points, those split the
    gaps first; the rest is interpolated by road km. Returns [(stage_index, stop_id, name, minutes, kind)]."""
    points = trip.get("pts", points)
    seq = seqs[trip["route_id"]]
    idx = {}
    for i, (sid, km, *_) in enumerate(seq):
        idx.setdefault(sid, i)
    anchors = {idx[points[p]["stop_id"]]: (m, "timetable") for p, m in trip["timed"] if points[p]["stop_id"] in idx}
    first_i = idx[points[trip["timed"][0][0]]["stop_id"]]
    end_i = idx[points[trip["ends_at"]]["stop_id"]]
    forward = end_i >= first_i
    # running-time profile: add points named in the source's section times, scaled to the trip's own total
    prof = [(a, b, m) for a, b, m in trip["profile"] if a in points and b in points and points[a]["stop_id"] in idx and points[b]["stop_id"] in idx]
    if prof and len(anchors) == 1 and end_i != first_i:
        # only a departure is printed (e.g. a short trip): walk the section times from the start to the trip's end
        nbr = {}                                    # section times work in both directions
        for a, b, m in prof:
            ia, ib = idx[points[a]["stop_id"]], idx[points[b]["stop_id"]]
            nbr.setdefault(ia, []).append((ib, m)); nbr.setdefault(ib, []).append((ia, m))
        lo_e, hi_e = min(first_i, end_i), max(first_i, end_i)
        t, i = anchors[first_i][0], first_i
        while i != end_i:
            step = [(j, m) for j, m in nbr.get(i, []) if lo_e <= j <= hi_e and (j > i) == forward]
            if not step:
                break
            i, m = step[0]; t += m
            anchors.setdefault(i, (t, "section_time"))
    if prof and len(anchors) >= 2:
        chain = {}
        for a, b, m in prof:
            ia, ib = idx[points[a]["stop_id"]], idx[points[b]["stop_id"]]
            chain[(min(ia, ib), max(ia, ib))] = m
        lo_i, hi_i = min(anchors), max(anchors)
        # walk sections inside [lo_i, hi_i] in route order
        secs = sorted((k, m) for k, m in chain.items() if lo_i <= k[0] and k[1] <= hi_i)
        total_prof = sum(m for _, m in secs)
        if secs and total_prof and secs[0][0][0] == lo_i and secs[-1][0][1] == hi_i:
            t_lo, t_hi = anchors[lo_i][0], anchors[hi_i][0]
            span = t_hi - t_lo if forward else t_lo - t_hi
            acc = 0
            for (a_i, b_i), m in secs[:-1]:
                acc += m
                frac = acc / total_prof
                t = t_lo + span * frac if forward else t_lo - span * frac
                anchors.setdefault(b_i, (round(t), "section_time"))
    out = []
    keys = sorted(anchors)
    lo, hi = keys[0], keys[-1]
    for i in range(lo, hi + 1):
        sid, km, name = seq[i][:3]
        if i in anchors:
            out.append((i, sid, name, anchors[i][0], anchors[i][1])); continue
        a = max(k for k in keys if k < i); b = min(k for k in keys if k > i)
        ka, kb = seq[a][1], seq[b][1]
        if km is None or ka is None or kb is None or kb == ka:
            continue
        frac = (km - ka) / (kb - ka)
        t = anchors[a][0] + (anchors[b][0] - anchors[a][0]) * frac
        out.append((i, sid, name, round(t), "estimated"))
    return out if forward else list(reversed(out))


def gtfs_time(m):
    return f"{m // 60:02d}:{m % 60:02d}:00"


def trip_speeds(trips, points, seqs):
    """km/h of each trip between its first and last printed time, by service type"""
    out = {}
    for t in trips:
        if len(t["timed"]) < 2:
            continue
        km = km_along(seqs[t["route_id"]], t["pts"][t["timed"][0][0]]["stop_id"], t["pts"][t["timed"][-1][0]]["stop_id"])
        mins = t["timed"][-1][1] - t["timed"][0][1]
        if km and mins > 0:
            out.setdefault(t["service"], []).append(km / (mins / 60))
    return out


def speed_for(km, fit):
    return min(45.0, max(25.0, fit[0] + fit[1] * math.log(max(km, 5))))


def fit_speed(trips, seqs, by_route):
    """least-squares fit of route speed (normal service, whole route) against ln(route km)"""
    pts = []
    for rid, items in by_route.items():
        seq = seqs.get(rid)
        if not seq or seq[-1][1] is None:
            continue
        ends = {seq[0][0], seq[-1][0]}
        mins = [est[-1][3] - est[0][3] for t, est in items if t["service"] == "normal"
                and ends <= {sid for _, sid, _, _, k in est if k == "timetable"}]
        if mins:
            km = seq[-1][1]
            pts.append((math.log(km), km / (statistics.median(mins) / 60)))
    if len(pts) < 5:
        return None
    mx = sum(x for x, _ in pts) / len(pts); my = sum(y for _, y in pts) / len(pts)
    b = sum((x - mx) * (y - my) for x, y in pts) / sum((x - mx) ** 2 for x, _ in pts)
    return my - b * mx, b


def write_outputs(sources, points, seqs, trips):
    """dataset/timetable_sources.csv, trips.csv, trip_times.csv; GTFS trips; journey times in routes.csv"""
    def wcsv(path, header, rows):
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n"); w.writerow(header); w.writerows(rows)
    gtfs = os.path.join(DS, "gtfs_subset")
    gtfs_stops = {r["stop_id"] for r in csv.DictReader(open(os.path.join(gtfs, "stops.txt")))}
    names = {}
    for rid, seq in seqs.items():
        for sid, _, name, _ in seq:
            names[sid] = name
    wcsv(os.path.join(DS, "timetable_sources.csv"),
         ["source_id", "publisher", "route_ids", "title", "service", "days", "effective_date", "seen_date",
          "length_km", "running_times", "source_url", "file", "notes"],
         [[s["source_id"], "NTC", s["route_ids"], s["title"], s["service"], s["days"], s["effective_date"], s["seen_date"],
           s["length_km"], s["running_times"], s["source_url"], s["file"], s["notes"]] for s in sources.values()])
    trip_rows, time_rows, g_trips, g_times, by_route = [], [], [], [], {}
    for t in trips:
        tid = f"{t['source']}:{t['direction']}:{t['trip']}"
        est = estimate_stop_times(t, points, seqs)
        if not est:
            continue
        seq = seqs[t["route_id"]]
        forward = est[-1][0] >= est[0][0]
        src = sources[t["source"]]
        trip_rows.append([len(trip_rows) + 1, tid, t["route_id"], t["source"], t["direction"], est[0][1], est[-1][1], t["service"], t["days"],
                          t["operator"], t["note"], hhmm(est[0][3]), hhmm(est[-1][3]), len(t["timed"]), src["effective_date"]])
        for n, (i, sid, _, m, kind) in enumerate(est, start=1):
            time_rows.append([len(trip_rows), n, seq[i][3], sid, hhmm(m), kind])
        by_route.setdefault(t["route_id"], []).append((t, est))
        if t["days"] == "special_day":
            continue            # GTFS calendars need dates; NTC does not say which days are "special"
        g_trips.append([t["route_id"], t["source"], tid, names.get(est[-1][1], ""), 0 if forward else 1, t["route_id"] if forward else ""])
        n = 0
        for i, sid, _, m, kind in est:
            if sid not in gtfs_stops:
                continue
            n += 1
            g_times.append([tid, gtfs_time(m), gtfs_time(m), sid, n, 1 if kind == "timetable" else 0])
    wcsv(os.path.join(DS, "trips.csv"),
         ["trip_no", "trip_id", "route_id", "source_id", "direction", "from_stop_id", "to_stop_id", "service", "days", "operator",
          "note", "departure", "arrival", "n_timetable_times", "effective_date"], trip_rows)
    wcsv(os.path.join(DS, "trip_times.csv"), ["trip_no", "seq", "stage", "stop_id", "time", "kind"], time_rows)
    # GTFS: trips with stop times for the routes that have an NTC timetable
    cal = {}
    for t in trips:
        if t["days"] != "special_day":
            cal[t["source"]] = sources[t["source"]]["effective_date"].replace("-", "")
    wcsv(os.path.join(gtfs, "calendar.txt"),
         ["service_id", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "start_date", "end_date"],
         [[sid, 1, 1, 1, 1, 1, 1, 1, start, GTFS_END] for sid, start in sorted(cal.items())])
    wcsv(os.path.join(gtfs, "trips.txt"), ["route_id", "service_id", "trip_id", "trip_headsign", "direction_id", "shape_id"], g_trips)
    wcsv(os.path.join(gtfs, "stop_times.txt"), ["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence", "timepoint"], g_times)
    version = open(os.path.join(ROOT, "VERSION")).read().strip()
    wcsv(os.path.join(gtfs, "feed_info.txt"),
         ["feed_publisher_name", "feed_publisher_url", "feed_lang", "feed_start_date", "feed_end_date", "feed_version"],
         [["Sri Lanka bus network dataset", "https://github.com/kavindadimuthu/sri-lanka-bus-network", "en",
           min(cal.values()) if cal else "", GTFS_END, version]])
    # journey times: from a timetable where a route has one, otherwise estimated from road length at a speed
    # that grows with route length (short town routes are slow, long open-road routes faster), fitted to the
    # normal-service routes that have a timetable: kmh = a + b * ln(km)
    speeds = trip_speeds(trips, points, seqs)
    kmh = statistics.median(speeds.get("normal") or [33])
    fit = fit_speed(trips, seqs, by_route) or (kmh, 0.0)
    rpath = os.path.join(DS, "routes.csv")
    rows = list(csv.DictReader(open(rpath)))
    cols = [c for c in rows[0].keys() if c not in ("journey_min", "journey_min_source")] + ["journey_min", "journey_min_source"]
    n_tt = 0
    for r in rows:
        seq = seqs.get(r["route_id"], [])
        ends = {seq[0][0], seq[-1][0]} if seq else set()
        full = {}
        for t, est in by_route.get(r["route_id"], []):
            printed = {sid for _, sid, _, _, k in est if k == "timetable"}
            if ends <= printed:
                full.setdefault(t["service"], []).append(est[-1][3] - est[0][3])
        if full:
            svc = "normal" if "normal" in full else sorted(full)[0]
            r["journey_min"] = round(statistics.median(full[svc]))
            r["journey_min_source"] = "timetable" if svc == "normal" else f"timetable_{svc}"
            n_tt += 1
        elif r["length_km"]:
            km = float(r["length_km"])
            r["journey_min"] = round(km / speed_for(km, fit) * 60)
            r["journey_min_source"] = "estimated"
        else:
            r["journey_min"] = r["journey_min_source"] = ""
    with open(rpath, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, lineterminator="\n"); w.writeheader(); w.writerows(rows)
    print(f"wrote {len(trip_rows)} trips, {len(time_rows)} stop times, GTFS {len(g_trips)} trips; "
          f"journey times: {n_tt} from timetables, rest estimated at {fit[0]:.1f} + {fit[1]:.2f} ln(km) km/h "
          f"({speed_for(30, fit):.0f} km/h at 30 km, {speed_for(300, fit):.0f} km/h at 300 km)")
    return kmh


def main():
    sources, points, seqs, trips, problems = check_and_estimate()
    print(f"timetables: {len(sources)} sources, {len(trips)} trips")
    by = {}
    for t in trips:
        by.setdefault((t["source"], t["direction"]), []).append(t)
    for (sid, d), ts in by.items():
        durs = [x["timed"][-1][1] - x["timed"][0][1] for x in ts if len(x["timed"]) > 1]
        first = min(x["timed"][0][1] for x in ts); last = max(x["timed"][0][1] for x in ts)
        line = f"  {sid} {d}: {len(ts)} trips, first {hhmm(first)}, last {hhmm(last)}"
        if durs:
            km = [km_along(seqs[x["route_id"]], x["pts"][x["timed"][0][0]]["stop_id"], x["pts"][x["timed"][-1][0]]["stop_id"]) for x in ts if len(x["timed"]) > 1]
            line += f", journey median {hhmm(int(statistics.median(durs)))} ({min(durs)}-{max(durs)} min)"
            sp = [k / (m / 60) for k, m in zip(km, durs) if k and m]
            if sp:
                line += f", {statistics.median(sp):.0f} km/h"
        print(line)
    if problems:
        print(f"{len(problems)} problem(s):")
        for p in problems:
            print("  -", p)
    else:
        print("checks passed")
    if "--json" in sys.argv:
        path = sys.argv[sys.argv.index("--json") + 1]
        out = []
        for t in trips:
            est = estimate_stop_times(t, points, seqs)
            out.append({k: t[k] for k in ("source", "direction", "trip", "route_id", "service", "days", "ends_at", "note")}
                       | {"timed": [(p, hhmm(m)) for p, m in t["timed"]],
                          "stops": [{"stage_index": i, "stop_id": s, "name": n, "time": hhmm(m), "kind": k} for i, s, n, m, k in est]})
        json.dump(out, open(path, "w"), ensure_ascii=False, indent=1)
        print(f"trips with stop times -> {path}")
    if problems:
        sys.exit(1)
    if "--write" in sys.argv:
        write_outputs(sources, points, seqs, trips)


if __name__ == "__main__":
    main()
