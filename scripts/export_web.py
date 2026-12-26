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
          "hq": num(r["share_high_conf"], 2), "parts": r["component_routes"].split(";") if r["component_routes"] else []}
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
    dump("routes.json", R)
    dump("seq.json", seq)
    dump("overview.json", overview)
    build = json.load(open(os.path.join(ROOT, "work", "dataset_build.json"))) if os.path.exists(os.path.join(ROOT, "work", "dataset_build.json")) else {}
    dump("meta.json", {"version": version, "built": build.get("built") or build.get("date"),
                       "n_routes": len(R), "n_stops": len(S), "n_route_stops": sum(len(v[0]) for v in seq.values()),
                       "fares": fares, "fare_date": routes[0]["fare_effective_date"] if routes else None,
                       "repo": "https://github.com/kavindadimuthu/sri-lanka-bus-network"})
    size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    print(f"web data: {len(R)} routes, {len(S)} stops -> {OUT} ({size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
