#!/usr/bin/env python3
"""Pack dataset/ into release files for a GitHub Release -> releases/<VERSION>/

  sri_lanka_bus_network_<v>_csv.zip       CSV tables (incl. timetables) + decision log + docs + stop ID registry
  sri_lanka_bus_network_<v>_geo.zip       GeoPackage + GeoJSON (stops, route shapes) + docs
  sri_lanka_bus_network_<v>_gtfs.zip      GTFS (trips and stop times for routes with a timetable)
  network_map_<v>.html                    interactive map (single file)
  SHA256SUMS                              checksums of the files above

Upload the files to the GitHub Release for tag v<VERSION>. Never add cache/, work/ or .env.
"""
import hashlib, os, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT
from stop_ids import release_label

v = release_label()
DS = os.path.join(ROOT, "dataset")
OUT = os.path.join(ROOT, "releases", v)
os.makedirs(OUT, exist_ok=True)
DOCS = ["README.md", "DATA_DICTIONARY.md", "QA_REPORT.md"]
EXTRA = [(os.path.join(ROOT, "LICENSE"), "LICENSE"), (os.path.join(ROOT, "CHANGELOG.md"), "CHANGELOG.md")]

PACKS = {
    f"sri_lanka_bus_network_{v}_csv.zip": ["stops.csv", "routes.csv", "route_stops.csv", "fare_scale.csv",
                                                "timetable_sources.csv", "trips.csv", "trip_times.csv"] + DOCS
    + [f"provenance/{f}" for f in sorted(os.listdir(os.path.join(DS, "provenance")))],
    f"sri_lanka_bus_network_{v}_geo.zip": ["sri_lanka_bus_network.gpkg", "stops.geojson", "route_shapes.geojson"] + DOCS,
    f"sri_lanka_bus_network_{v}_gtfs.zip": [f"gtfs_subset/{f}" for f in sorted(os.listdir(os.path.join(DS, "gtfs_subset")))] + ["README.md"],
}

made = []
for name, files in PACKS.items():
    p = os.path.join(OUT, name)
    with zipfile.ZipFile(p, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in files:
            z.write(os.path.join(DS, f), f)
        for src, arc in EXTRA:
            if os.path.exists(src):
                z.write(src, arc)
        if name.endswith("_csv.zip"):
            z.write(os.path.join(ROOT, "registry", "stop_ids.csv"), "stop_ids_registry.csv")
    made.append(p)
mp = os.path.join(OUT, f"network_map_{v}.html")
with open(os.path.join(DS, "network_map.html"), "rb") as a, open(mp, "wb") as b:
    b.write(a.read())
made.append(mp)

with open(os.path.join(OUT, "SHA256SUMS"), "w") as f:
    for p in made:
        f.write(f"{hashlib.sha256(open(p, 'rb').read()).hexdigest()}  {os.path.basename(p)}\n")
for p in made:
    print(f"{os.path.getsize(p) / 1e6:7.1f} MB  {os.path.relpath(p, ROOT)}")
print(f"checksums -> {os.path.relpath(os.path.join(OUT, 'SHA256SUMS'), ROOT)}")
