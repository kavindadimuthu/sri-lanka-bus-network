#!/usr/bin/env python3
"""Stage 3d: put route terminals that are plain town names on the town's bus stand.

For first/last stages whose name is a town/locality (no explicit stop type), search
"<town> bus stand" (Places Text Search, New) and accept a bus/transit station within 5 km of the
current position whose name contains the town (Sinhala or romanised). Adds to work/occ_google.json.
"""
import json, os, sys, collections, re
import concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav, google, BudgetExceeded, budget_left
from sinhala_text import romanise, key_si, key_lat, core_en, parse_stop, normalise_si
from build_dataset import EXONYM
from rapidfuzz import fuzz

SI_RX = re.compile(r"[඀-෿]")


def main():
    occ = json.load(open(os.path.join(WORK, "occ_geo.json")))
    last = collections.defaultdict(int)
    for o in occ:
        last[o["route"]] = max(last[o["route"]], o["stage"])
    term = [o for o in occ if (o["stage"] == 0 or o["stage"] == last[o["route"]]) and o["stop_type"] in ("locality", "town", "bus_stand")
            and "pos" in o and not (o.get("anchor") or {}).get("via") == "terminal_bus_stand"
            and not (o["geo"] == "anchor" and (o.get("anchor") or {}).get("cat") in ("bus_station", "google:bus_station"))]
    groups = {}
    for o in term:
        groups.setdefault(o["name_si"], []).append(o)
    print("terminal names", len(groups), "budget", budget_left("places_textsearch_pro"), file=sys.stderr)
    out = json.load(open(os.path.join(WORK, "occ_google.json")))
    stats = collections.Counter()

    def solve(item):
        nm, lst = item
        core = parse_stop(nm)[0]
        en = EXONYM.get(core) or romanise(core)
        # reference position: most common position among occurrences
        ref = lst[0]["pos"]
        body = {"textQuery": f"{en} bus stand", "languageCode": "en", "regionCode": "lk",
                "locationBias": {"circle": {"center": {"latitude": ref[0], "longitude": ref[1]}, "radius": 8000.0}}}
        try:
            d = google("places_textsearch_pro", "https://places.googleapis.com/v1/places:searchText", data=body,
                       fieldmask="places.id,places.displayName,places.location,places.types,places.formattedAddress")
        except BudgetExceeded:
            return nm, None, "budget"
        except Exception:
            return nm, None, "error"
        best = None
        for p in d.get("places", []):
            types = set(p.get("types", []))
            if not types & {"bus_station", "transit_station", "transit_depot", "bus_stop"}:
                continue
            loc = (p["location"]["latitude"], p["location"]["longitude"])
            dist = min(hav(loc, tuple(o["pos"])) for o in lst) / 1000
            if dist > max(5.0, max(o.get("uncert_km", 0) for o in lst)):
                continue
            name = p.get("displayName", {}).get("text", "")
            a, b = key_lat(en), key_lat(name)
            ok = a and a in b or fuzz.partial_ratio(a, b) >= 85 if a and b else False
            if not ok:
                continue
            sc = (1.0 if "bus_station" in types else 0.6) - dist / 10 + (0.3 if re.search(r"(central|main|bus stand|bus station)", name.lower()) else 0)
            if best is None or sc > best[0]:
                best = (sc, p, loc, dist)
        if not best:
            return nm, None, "not_found"
        _, p, loc, dist = best
        return nm, {"src": "google_places", "lat": loc[0], "lon": loc[1], "raw_lat": loc[0], "raw_lon": loc[1],
                    "name": p.get("displayName", {}).get("text", ""), "place_id": p.get("id"), "types": p.get("types", [])[:6],
                    "address": p.get("formattedAddress", ""), "cat": "google:bus_station", "sim": 0.95, "compat": 0.5,
                    "off_m": 0, "d_exp_km": round(dist, 2), "via": "terminal_bus_stand",
                    "query": f"{en} bus stand", "pass": "terminal", "n_results": len(d.get("places", [])),
                    "search_center": [round(ref[0], 5), round(ref[1], 5)], "search_radius_km": 8.0}, "found"

    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        for nm, res, st in ex.map(solve, groups.items()):
            stats[st] += 1
            if res:
                for o in groups[nm]:
                    out[f'{o["route"]}|{o["stage"]}'] = res
    json.dump(out, open(os.path.join(WORK, "occ_google.json"), "w"), ensure_ascii=False)
    print(dict(stats), "budget left", budget_left("places_textsearch_pro"))


if __name__ == "__main__":
    main()
