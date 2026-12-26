#!/usr/bin/env python3
"""Compact copies of the dataset for the web platform (web/public/data/).

The site is static on the data side: it reads these files in the browser and never touches the dataset itself.
Files:
  meta.json            version, build date, counts, fare scale (fare by number of stages travelled)
  stops.json           one row per stop: [id, name_en, name_si, name_ta, lat, lon, type, district, province,
                        n_routes, confidence class h/m/l/e, loc_method]
  routes.json          one object per route (names, via, length, fare, stops, provinces, quality)
  seq.json             per route: stop row numbers (index into stops.json) and fare stages, in route order
  shapes/<id>.json     road shape of one route, encoded polyline (precision 5), simplified to ~15 m
  overview.json        all route shapes simplified to ~150 m, for the network overview map
  timetables/<id>.json NTC timetable of one route (only routes that have one): trips grouped by source and
                       direction, minutes after midnight at every stop of the route (printed or estimated)
Route ids contain "/", file names use "~" instead.
"""
import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT  # noqa: E402

from shapely.geometry import LineString  # noqa: E402

D = os.path.join(ROOT, "dataset")
OUT = os.path.join(ROOT, "web", "public", "data")


def enc(coords):
    """Google encoded polyline of [(lat, lon), ...], precision 5."""
    out, plat, plon = [], 0, 0
    for lat, lon in coords:
        ilat, ilon = round(lat * 1e5), round(lon * 1e5)
        for v in (ilat - plat, ilon - plon):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1F)) + 63))
                v >>= 5
            out.append(chr(v + 63))
        plat, plon = ilat, ilon
    return "".join(out)


def safe(rid):
    return rid.replace("/", "~")


def num(x, nd=None):
    if x in (None, ""):
        return None
    v = float(x)
    return round(v, nd) if nd is not None else v


def main():
    os.makedirs(os.path.join(OUT, "shapes"), exist_ok=True)
    version = open(os.path.join(ROOT, "VERSION")).read().strip()
    stops = list(csv.DictReader(open(os.path.join(D, "stops.csv"))))
    idx = {s["stop_id"]: i for i, s in enumerate(stops)}
    cls = {"high": "h", "medium": "m", "low": "l"}
    S = [[s["stop_id"], s["name_en"], s["name_si"], s["name_ta"], num(s["lat"], 6), num(s["lon"], 6), s["stop_type"],
          (s["district"] or "").replace(" District", ""), (s["province"] or "").replace(" Province", ""),
          int(s["n_routes"] or 0), cls.get(s["loc_confidence_class"], "e"), s["loc_method"]] for s in stops]
    routes = list(csv.DictReader(open(os.path.join(D, "routes.csv"))))
    R = [{"id": r["route_id"], "base": r["route_base"], "type": r["route_type"],
          "o": r["origin_en"], "d": r["destination_en"], "o_si": r["origin_si"], "d_si": r["destination_si"],
          "via": r["via_en"], "km": num(r["length_km"], 1), "fare": num(r["full_fare_lkr"]),
          "n": int(r["n_stops_listed"]), "stages": int(float(r["max_stage"])),
          "prov": r["provinces"].replace(" Province", "").split(";") if r["provinces"] else [],
          "dist": r["districts"].replace(" District", "").split(";") if r["districts"] else [],
          "hq": num(r["share_high_conf"], 2), "parts": r["component_routes"].split(";") if r["component_routes"] else [],
          "jm": int(r["journey_min"]) if r.get("journey_min") else None,
          "js": {"timetable": "t", "timetable_luxury": "tl", "timetable_semi_luxury": "ts", "estimated": "e"}.get(r.get("journey_min_source", ""))}
         for r in routes]
    seq = {}
    for row in csv.DictReader(open(os.path.join(D, "route_stops.csv"))):
        s = seq.setdefault(row["route_id"], [[], []])
        s[0].append(idx[row["stop_id"]])
        s[1].append(int(row["stage"]))
    # [stages, normal, semi-luxury, luxury]; normal stays second so older cached pages still read it
    fares = [[int(r["stages_travelled"]), float(r["fare_lkr"]), float(r["fare_semi_luxury_lkr"]), float(r["fare_luxury_lkr"])]
             for r in csv.DictReader(open(os.path.join(D, "fare_scale.csv")))]
    gj = json.load(open(os.path.join(D, "route_shapes.geojson")))
    overview = {}
    for f in gj["features"]:
        rid = f["properties"]["route_id"]
        line = LineString(f["geometry"]["coordinates"])
        fine = line.simplify(0.00013, preserve_topology=False)
        coarse = line.simplify(0.0014, preserve_topology=False)
        json.dump({"id": rid, "p": enc([(y, x) for x, y in fine.coords])},
                  open(os.path.join(OUT, "shapes", safe(rid) + ".json"), "w"), separators=(",", ":"))
        overview[rid] = enc([(y, x) for x, y in coarse.coords])
    dump = lambda name, obj: json.dump(obj, open(os.path.join(OUT, name), "w"), ensure_ascii=False, separators=(",", ":"))
    dump("stops.json", S)
    dump("seq.json", seq)
    dump("overview.json", overview)
    build = json.load(open(os.path.join(ROOT, "work", "dataset_build.json"))) if os.path.exists(os.path.join(ROOT, "work", "dataset_build.json")) else {}
    tt_routes = write_timetables(stops, idx)
    svc = {}                                       # service types seen in a route's timetable trips
    if os.path.exists(os.path.join(D, "trips.csv")):
        for t in csv.DictReader(open(os.path.join(D, "trips.csv"))):
            svc.setdefault(t["route_id"], set()).add(t["service"])
    for r in R:
        r["tt"] = 1 if r["id"] in tt_routes else 0
        r["sv"] = sorted(svc.get(r["id"], set()) - {"normal"})
    dump("routes.json", R)
    dump("meta.json", {"version": version, "built": build.get("built") or build.get("date"),
                       "n_routes": len(R), "n_stops": len(S), "n_route_stops": sum(len(v[0]) for v in seq.values()),
                       "fares": fares, "fare_date": routes[0]["fare_effective_date"] if routes else None,
                       "repo": "https://github.com/kavindadimuthu/sri-lanka-bus-network",
                       "kmh": kmh_estimate(routes)})
    size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    print(f"web data: {len(R)} routes, {len(S)} stops -> {OUT} ({size / 1e6:.1f} MB)")


def write_timetables(stops, idx):
    """timetables/<route>.json for routes with an NTC timetable; returns the set of those route ids"""
    tdir = os.path.join(OUT, "timetables")
    os.makedirs(tdir, exist_ok=True)
    for f in os.listdir(tdir):                     # drop files of routes that no longer have a timetable
        os.remove(os.path.join(tdir, f))
    paths = [os.path.join(D, f) for f in ("timetable_sources.csv", "trips.csv", "trip_times.csv")]
    if not all(os.path.exists(p) for p in paths):
        return set()
    srcs = {r["source_id"]: r for r in csv.DictReader(open(paths[0]))}
    trips = {r["trip_id"]: r for r in csv.DictReader(open(paths[1]))}
    pos = {}                                       # (route, stage) -> position in the route's stop list (seq.json)
    counter = {}
    for r in csv.DictReader(open(os.path.join(D, "route_stops.csv"))):
        n = counter.get(r["route_id"], 0); pos[(r["route_id"], r["stage"])] = n; counter[r["route_id"]] = n + 1
    times = {}
    no2id = {t["trip_no"]: tid for tid, t in trips.items()}
    for r in csv.DictReader(open(paths[2])):
        h, m = r["time"].split(":")
        times.setdefault(no2id[r["trip_no"]], []).append((r["stage"], int(h) * 60 + int(m), r["kind"]))
    # short timing-point names as printed in the timetables (Galle, not Galle Bus Stand)
    pnames = {}
    pp = os.path.join(ROOT, "sources", "timetables", "ntc", "points.csv")
    if os.path.exists(pp):
        pnames = {sid: r["point"] for r in csv.DictReader(open(pp)) for sid in r["stop_id"].split("|")}
    sid_at = {}
    for r in csv.DictReader(open(os.path.join(D, "route_stops.csv"))):
        sid_at[(r["route_id"], pos[(r["route_id"], r["stage"])])] = r["stop_id"]
    out = {}
    for tid, t in trips.items():
        rid = t["route_id"]
        ks = [(pos[(rid, st)], m, kind) for st, m, kind in times.get(tid, [])]
        if not ks:
            continue
        rev = ks[-1][0] < ks[0][0]
        lo, hi = min(k for k, _, _ in ks), max(k for k, _, _ in ks)
        arr = [None] * (hi - lo + 1)
        for k, m, _ in ks:
            arr[k - lo] = m
        g = out.setdefault(rid, {}).setdefault((t["source_id"], t["direction"]), {"rev": rev, "cols": set(), "trips": []})
        printed = [k for k, _, kind in ks if kind == "timetable"]
        g["cols"].update(printed)
        g["trips"].append({"k0": lo, "t": arr, "p": printed, "end": ks[-1][0], "o": t["operator"], "n": t["note"], "s": t["service"]})
    for rid, groups in out.items():
        G = []
        for (sid, direction), g in groups.items():
            s = srcs[sid]
            cols = sorted(g["cols"], reverse=g["rev"])
            G.append({"src": sid, "dir": direction, "rev": g["rev"], "cols": cols,
                      "names": [pnames.get(sid_at.get((rid, k)), "") for k in cols],
                      "days": s["days"], "service": s["service"], "trips": g["trips"]})
        S = {sid: {"title": srcs[sid]["title"], "service": srcs[sid]["service"], "days": srcs[sid]["days"],
                   "eff": srcs[sid]["effective_date"], "url": srcs[sid]["source_url"], "pub": srcs[sid]["publisher"]}
             for sid in {g["src"] for g in G}}
        json.dump({"id": rid, "sources": S, "groups": G}, open(os.path.join(tdir, safe(rid) + ".json"), "w"),
                  ensure_ascii=False, separators=(",", ":"))
    return set(out)


def kmh_estimate(routes):
    """the average speed used for estimated journey times (routes.csv journey_min_source = estimated)"""
    sp = [float(r["length_km"]) / (int(r["journey_min"]) / 60) for r in routes
          if r.get("journey_min_source") == "estimated" and r.get("journey_min") and r["length_km"]]
    return round(sorted(sp)[len(sp) // 2], 1) if sp else None


if __name__ == "__main__":
    main()
