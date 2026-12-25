"""Copy the OSM extract for the router, fixing road classes that are mis-tagged as expressways.

The NTC "Normal Fares" routes are ordinary bus services and do not use expressways, so the router is
queried with exclude=motorway (see common.osrm_route). A few ordinary roads are tagged highway=motorway
in OpenStreetMap; excluding them would push buses off roads they really use. This script rewrites only
those ways to an ordinary class and writes osm/sri-lanka-routing.osm.pbf for osrm-extract.
The original extract (osm/sri-lanka-latest.osm.pbf) is left untouched and is still used for stop/place features.

Each override names the evidence. Add new ones here, not by editing the extract.
Output: osm/sri-lanka-routing.osm.pbf, work/routing_overrides.json (every way changed).
"""
import json
import os
import sys

import osmium

sys.path.insert(0, os.path.dirname(__file__))
from common import ROOT, WORK  # noqa: E402

SRC = os.path.join(ROOT, "osm", "sri-lanka-latest.osm.pbf")
DST = os.path.join(ROOT, "osm", "sri-lanka-routing.osm.pbf")

OVERRIDES = [
    {"match": {"ref": "B658"},
     "set": {"highway": "primary", "toll": "no"},
     "road": "B658 Padawkema-Udamattala-Andarawewa Road",
     "evidence": "RDA national road list: Class B road, 13.35 km. Toll-free, 70 km/h. OSM tagged it trunk "
                 "2015-2019 and 2020-2026 ('Airport Road' / 'Padawkema - Mattala Road'); retagged motorway "
                 "on 2026-11-17, which the extract picked up."},
    {"match": {"name": "Golden Gate Kalyani"},
     "set": {"highway": "primary"},
     "road": "Golden Gate Kalyani (New Kelani Bridge)",
     "evidence": "Toll-free six-lane city bridge at Peliyagoda opened to the public in Nov 2021; tagged "
                 "primary_link in OSM until 2023, no expressway ref."},
]


def matches(tags, rule):
    if tags.get("highway") not in ("motorway", "motorway_link"):
        return False
    return all(tags.get(k) == v for k, v in rule["match"].items())


class Rewriter(osmium.SimpleHandler):
    def __init__(self, writer):
        super().__init__()
        self.w = writer
        self.changed = []

    def node(self, n):
        self.w.add_node(n)

    def relation(self, r):
        self.w.add_relation(r)

    def way(self, w):
        tags = {t.k: t.v for t in w.tags}
        for i, rule in enumerate(OVERRIDES):
            if matches(tags, rule):
                old = {k: tags.get(k) for k in rule["set"]}
                tags.update(rule["set"])
                self.changed.append({"way_id": w.id, "rule": i, "road": rule["road"], "old": old, "new": rule["set"]})
                self.w.add_way(w.replace(tags=tags))
                return
        self.w.add_way(w)


def main():
    if os.path.exists(DST):
        os.remove(DST)
    writer = osmium.SimpleWriter(DST)
    h = Rewriter(writer)
    h.apply_file(SRC)
    writer.close()
    out = {"source": os.path.basename(SRC), "output": os.path.basename(DST),
           "rules": OVERRIDES, "ways_changed": h.changed}
    json.dump(out, open(os.path.join(WORK, "routing_overrides.json"), "w"), indent=1, ensure_ascii=False)
    by = {}
    for c in h.changed:
        by[c["road"]] = by.get(c["road"], 0) + 1
    print(f"routing extract written: {DST}")
    for r in OVERRIDES:
        print(f"  {by.get(r['road'], 0):3d} ways -> {r['set']['highway']}: {r['road']}")
    if any(by.get(r["road"], 0) == 0 for r in OVERRIDES):
        print("  note: a rule matched no ways (OSM may have been fixed upstream)")


if __name__ == "__main__":
    main()
