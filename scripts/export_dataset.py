#!/usr/bin/env python3
"""Stage 5: write the published files from work/dataset_build.json into dataset/."""
import json, os, sys, csv, collections, datetime, statistics, re, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, WORK

OUT = os.path.join(ROOT, "dataset")
os.makedirs(OUT, exist_ok=True)
D = json.load(open(os.path.join(WORK, "dataset_build.json")))
stops, rs, routes, shapes, scale = D["stops"], D["route_stops"], D["routes"], D["shapes"], D["fare_scale"]

STOP_COLS = ["stop_id", "name_si", "name_en", "name_ta", "name_ta_source", "stop_type", "lat", "lon", "province", "district", "ds_division",
             "gn_division", "elevation_m", "n_routes", "is_terminal", "loc_method", "loc_confidence", "loc_confidence_class",
             "loc_source_id", "loc_source_name", "loc_name_match", "raw_lat", "raw_lon", "loc_offset_road_m",
             "loc_n_occurrences", "loc_spread_m", "loc_checks", "loc_review", "loc_updated", "name_si_source_variants", "route_ids",
             "review_status", "last_reviewed"]
RS_COLS = ["route_id", "stage", "stop_id", "name_si", "name_si_source", "name_en", "fare_lkr", "cum_km", "leg_km",
           "lat", "lon", "loc_method", "loc_confidence", "flags", "review_status"]
ROUTE_COLS = ["route_id", "route_base", "route_type", "component_routes", "origin_si", "destination_si", "origin_en",
              "destination_en", "via_si", "via_en", "first_stop_id", "last_stop_id", "n_stops_listed", "max_stage",
              "source_stage_gaps", "full_fare_lkr", "full_fare_semi_luxury_lkr", "full_fare_luxury_lkr", "length_km", "km_per_stage", "provinces", "districts", "n_provinces",
              "n_districts", "share_high_conf", "share_located_from_source", "share_interpolated", "source_pages",
              "fare_effective_date", "review_status"]


def write_csv(name, rows, cols):
    with open(os.path.join(OUT, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({k: ("" if r.get(k) is None else r.get(k)) for k in cols})


# decision log
PROV = D.get("provenance", {})
os.makedirs(os.path.join(OUT, "provenance"), exist_ok=True)
for name, rows_ in PROV.items():
    if name == "route_stop_decisions":
        rows_.sort(key=lambda r: (r["route_id"], r["stage"]))
    elif name == "stop_merges":
        rows_.sort(key=lambda r: (r["stop_id"], r["appearance_a"], r["appearance_b"]))
    else:
        rows_.sort(key=lambda r: r.get("stop_id") or r.get("route_id"))
    if rows_:
        write_csv(os.path.join("provenance", name + ".csv"), rows_, list(rows_[0].keys()))

rs.sort(key=lambda r: (r["route_id"], r["stage"]))
routes.sort(key=lambda r: r["route_id"])
write_csv("stops.csv", stops, STOP_COLS)
write_csv("route_stops.csv", rs, RS_COLS)
write_csv("routes.csv", routes, ROUTE_COLS)
with open(os.path.join(OUT, "fare_scale.csv"), "w", newline="") as f:
    w = csv.writer(f); w.writerow(["stages_travelled", "fare_lkr", "fare_semi_luxury_lkr", "fare_luxury_lkr"])
    for k, t in sorted(D["fare_tables"].items(), key=lambda kv: int(kv[0])):
        w.writerow([k, t["normal"], t["semi_luxury"], t["luxury"]])

# GeoJSON
def fc(features):
    return {"type": "FeatureCollection", "features": features}

stop_feats = [{"type": "Feature", "properties": {k: s.get(k) for k in STOP_COLS if k not in ("lat", "lon")},
               "geometry": {"type": "Point", "coordinates": [s["lon"], s["lat"]]}} for s in stops if s["lat"] is not None]
json.dump(fc(stop_feats), open(os.path.join(OUT, "stops.geojson"), "w"), ensure_ascii=False)
rmap = {r["route_id"]: r for r in routes}
shape_feats = [{"type": "Feature", "properties": {k: rmap[c].get(k) for k in ROUTE_COLS},
                "geometry": {"type": "LineString", "coordinates": [[p[1], p[0]] for p in pts]}} for c, pts in shapes.items()]
json.dump(fc(shape_feats), open(os.path.join(OUT, "route_shapes.geojson"), "w"), ensure_ascii=False)

# GeoPackage
import geopandas as gpd, pandas as pd
from shapely.geometry import Point, LineString
gpkg = os.path.join(OUT, "sri_lanka_bus_network.gpkg")
if os.path.exists(gpkg):
    os.remove(gpkg)
sdf = pd.DataFrame(stops)[STOP_COLS]
sg = gpd.GeoDataFrame(sdf[sdf.lat.notna()], geometry=[Point(xy) for xy in zip(sdf[sdf.lat.notna()].lon, sdf[sdf.lat.notna()].lat)], crs=4326)
sg.to_file(gpkg, layer="stops", driver="GPKG")
rg = gpd.GeoDataFrame([rmap[c] for c in shapes], geometry=[LineString([(p[1], p[0]) for p in pts]) for pts in shapes.values()], crs=4326)
rg[ROUTE_COLS + ["geometry"]].to_file(gpkg, layer="route_shapes", driver="GPKG")
rsdf = pd.DataFrame(rs)[RS_COLS]
rsg = gpd.GeoDataFrame(rsdf[rsdf.lat.notna()], geometry=[Point(xy) for xy in zip(rsdf[rsdf.lat.notna()].lon, rsdf[rsdf.lat.notna()].lat)], crs=4326)
rsg.to_file(gpkg, layer="route_stops", driver="GPKG")

# GTFS-compatible subset (no timetable in the source => no trips/stop_times)
G = os.path.join(OUT, "gtfs_subset")
os.makedirs(G, exist_ok=True)
with open(os.path.join(G, "stops.txt"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["stop_id", "stop_name", "stop_desc", "stop_lat", "stop_lon", "location_type"])
    for s in stops:
        if s["lat"] is not None:
            w.writerow([s["stop_id"], s["name_en"], s["name_si"], s["lat"], s["lon"], 0])
with open(os.path.join(G, "routes.txt"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["route_id", "agency_id", "route_short_name", "route_long_name", "route_desc", "route_type"])
    for r in routes:
        w.writerow([r["route_id"], "NTC", r["route_id"], f'{r["origin_en"]} - {r["destination_en"]}', f'{r["origin_si"]} - {r["destination_si"]}', 3])
with open(os.path.join(G, "agency.txt"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["agency_id", "agency_name", "agency_url", "agency_timezone"])
    w.writerow(["NTC", "National Transport Commission (route permits, inter-provincial)", "https://www.ntc.gov.lk", "Asia/Colombo"])
with open(os.path.join(G, "shapes.txt"), "w", newline="") as f:
    w = csv.writer(f); w.writerow(["shape_id", "shape_pt_lat", "shape_pt_lon", "shape_pt_sequence"])
    for c, pts in shapes.items():
        for i, p in enumerate(pts):
            w.writerow([c, p[0], p[1], i])
print("files written")
