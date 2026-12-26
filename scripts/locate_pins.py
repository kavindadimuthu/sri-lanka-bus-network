#!/usr/bin/env python3
"""Stage 3e: put stops on Google's own bus-stop pins where one with the same name is nearby.

Every Google Places response the pipeline has saved (cache/) lists places around the searched spot, and many of
them are bus stops ("Hambanthota Ds Office", "Maha Lewaya Office" ...). Earlier passes only looked at those lists
for stops that were still unplaced, so a weak early answer (a village centre, an area centre from Geocoding, a
road) kept a stop away from the real bus-stop pin. This step makes no Google calls: it reads the saved responses,
keeps places typed bus_stop / bus_station / transit_station, and gives a stop the pin when

  * the names match after abbreviation and synonym folding (sinhala_text.match_key / names_match), and
  * the pin is near where the route already puts the stop: 1 km for a stop matched to a specific place, 3 km for
    one placed at a village / area centre or on a road, and the estimate's uncertainty (1.5-5 km) for an estimated
    stop.

The route-geometry step then checks pins like any other candidate (road distance vs fare stages, stage residual,
detours). Input: work/occ_geo.json (first geometry pass of the local stage), cache/. Output: work/occ_pins.json.
"""
import collections
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, WORK, hav  # noqa: E402
from sinhala_text import expand_abbr_si, match_key, names_match, normalise_si, parse_stop, romanise  # noqa: E402
from build_dataset import EXONYM, english_name  # noqa: E402

TRANSIT = {"bus_stop", "bus_station", "transit_station", "transit_stop", "transit_depot"}
AREA = {"locality", "sublocality", "sublocality_level_1", "neighborhood", "administrative_area_level_3",
        "administrative_area_level_4", "route", "political"}
CELL = 0.05


def load_pins():
    pins = {}
    for f in glob.glob(os.path.join(ROOT, "cache", "**", "*.json"), recursive=True):
        try:
            d = json.load(open(f))
        except Exception:
            continue
        if not isinstance(d, dict):
            continue
        for p in (d.get("places") or d.get("results") or []):
            if not isinstance(p, dict) or not set(p.get("types", [])) & TRANSIT:
                continue
            name = (p.get("displayName") or {}).get("text") or p.get("name")
            loc = p.get("location") or (p.get("geometry") or {}).get("location") or {}
            lat, lon = loc.get("latitude", loc.get("lat")), loc.get("longitude", loc.get("lng"))
            pid = p.get("id") or p.get("place_id")
            if not (name and lat and pid):
                continue
            k = match_key(name)
            if len(k[0]) < 4:
                continue
            pins[pid] = {"place_id": pid, "name": name, "lat": lat, "lon": lon, "types": p.get("types", [])[:6], "key": k}
    grid = collections.defaultdict(list)
    for p in pins.values():
        grid[(int(p["lat"] / CELL), int(p["lon"] / CELL))].append(p)
    return pins, grid


def near(grid, lat, lon, km):
    r = int(km / 5.5) + 1
    ci, cj = int(lat / CELL), int(lon / CELL)
    for i in range(ci - r, ci + r + 1):
        for j in range(cj - r, cj + r + 1):
            for p in grid.get((i, j), ()):
                d = hav((lat, lon), (p["lat"], p["lon"])) / 1000
                if d <= km:
                    yield p, d


def stop_names(o):
    """English forms of the stop's name to compare with pin labels (abbreviations expanded, alternatives split)."""
    n = expand_abbr_si(normalise_si(o["name_si"]))
    parts = [n] + re.findall(r"\(([^)]*)\)", n) + [x for x in re.split(r"\s*/\s*", re.sub(r"\([^)]*\)", "", n)) if x]
    out = set()
    for part in parts:
        part = part.strip()
        if not part:
            continue
        core, typ = parse_stop(part)[:2]
        out.add(english_name(part, core, typ, None))
        out.add(romanise(part))
        if EXONYM.get(core):
            out.add(EXONYM[core])
    return {(b, frozenset(t)) for b, t in (match_key(x) for x in out if x)}


def kind(o):
    """how firmly the route already places this stop: 'stop' (already a bus stop), 'place', 'weak', 'estimate'"""
    if o.get("geo") != "anchor":
        return "estimate"
    a = o["anchor"]
    types = set(a.get("types", []))
    if a.get("cat") in ("bus_stop", "bus_station", "google:bus_station", "google:bus_stop") or types & TRANSIT:
        return "stop"
    if a.get("src") == "google_geocode" and types & AREA:
        return "weak"
    if a.get("src") == "google_places" and types & AREA and not types & {"establishment", "point_of_interest"}:
        return "weak"
    if str(a.get("cat", "")).startswith("place:"):
        return "weak"
    return "place"


LIMIT_KM = {"place": 1.0, "weak": 3.0}


def main():
    occ = json.load(open(os.path.join(WORK, "occ_geo.json")))
    pins, grid = load_pins()
    out, stats, by_kind = {}, collections.Counter(), collections.Counter()
    for o in occ:
        if "pos" not in o:
            continue
        k = kind(o)
        if k == "stop":
            continue
        lim = LIMIT_KM.get(k) or min(5.0, max(1.5, (o.get("uncert_km") or 1.0) + 0.5))
        keys = stop_names(o)
        best = None
        for p, d in near(grid, o["pos"][0], o["pos"][1], lim):
            sc = max((names_match(kk, p["key"]) for kk in keys), default=0)
            if sc and (best is None or (sc, -d) > (best[0], -best[1])):
                best = (sc, d, p)
        if not best:
            continue
        sc, d, p = best
        prev = o.get("anchor") or {}
        out[f'{o["route"]}|{o["stage"]}'] = {
            "src": "google_places", "lat": p["lat"], "lon": p["lon"], "raw_lat": p["lat"], "raw_lon": p["lon"],
            "name": p["name"], "place_id": p["place_id"], "types": p["types"], "cat": "google:bus_stop",
            "sim": round(sc / 100, 2), "compat": 0.5, "off_m": 0, "d_exp_km": round(d, 2), "via": "bus_stop_pin",
            "replaced": {"kind": k, "src": prev.get("src") or o.get("geo"), "name": prev.get("name"),
                         "dist_km": round(d, 2)},
        }
        stats["pinned"] += 1
        by_kind[k] += 1
    json.dump(out, open(os.path.join(WORK, "occ_pins.json"), "w"), ensure_ascii=False)
    print(f"bus-stop pins in saved responses: {len(pins)}; stops put on a pin: {stats['pinned']} "
          f"(was: {dict(by_kind)})")


if __name__ == "__main__":
    main()
