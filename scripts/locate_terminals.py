#!/usr/bin/env python3
"""Stage 3d: put route terminals that are plain town names on the town's bus stand.

For first/last stages whose name is a town/locality (no explicit stop type), search
"<town> bus stand" (Places Text Search, New) and accept a bus/transit station within 5 km of the
current position whose name contains the town (Sinhala or romanised). Adds to work/occ_google.json.

Terminals are grouped by name AND place: occurrences of the same name more than CLUSTER_KM apart are different
towns (e.g. Kirinda near Puhulwella and Kirinda near Tissamaharama) and get separate searches. A result is given
only to the occurrences that are themselves within the distance limit, not to every occurrence of the name.

REDO=<route|stage>[,...]  re-solve these terminals: drop their saved bus-stand result and search again from the
                          position the route itself gives them (its OSM name match). Only these
                          terminals are searched, so a REDO run costs one Google call per new search.
"""
import json, os, sys, collections, re
import concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav, google, BudgetExceeded, budget_left
from sinhala_text import romanise, key_si, key_lat, core_en, parse_stop, normalise_si
from build_dataset import EXONYM
from rapidfuzz import fuzz

SI_RX = re.compile(r"[඀-෿]")


CLUSTER_KM = 20.0


def own_pos(o):
    """Position the route itself gives this terminal, ignoring an earlier bus-stand result."""
    if (o.get("anchor") or {}).get("via") == "terminal_bus_stand":
        if o.get("osm"):
            return [o["osm"]["lat"], o["osm"]["lon"]]
        return None  # nothing independent of the old result: leave it to manual review
    return o["pos"]


def clusters(lst):
    """Single-linkage groups of occurrences whose positions are within CLUSTER_KM of each other."""
    out = []
    for o in lst:
        hit = [c for c in out if any(hav(tuple(o["_p"]), tuple(x["_p"])) / 1000 <= CLUSTER_KM for x in c)]
        merged = [o] + [x for c in hit for x in c]
        out = [c for c in out if c not in hit] + [merged]
    return out


def main():
    occ = json.load(open(os.path.join(WORK, "occ_geo.json")))
    redo = {k for k in os.environ.get("REDO", "").split(",") if k}
    last = collections.defaultdict(int)
    for o in occ:
        last[o["route"]] = max(last[o["route"]], o["stage"])
    if redo:
        term = [o for o in occ if f'{o["route"]}|{o["stage"]}' in redo and "pos" in o]
    else:
        term = [o for o in occ if (o["stage"] == 0 or o["stage"] == last[o["route"]]) and o["stop_type"] in ("locality", "town", "bus_stand")
                and "pos" in o and not (o.get("anchor") or {}).get("via") == "terminal_bus_stand"
                and not (o["geo"] == "anchor" and (o.get("anchor") or {}).get("cat") in ("bus_station", "google:bus_station"))]
    by_name = {}
    for o in term:
        o["_p"] = own_pos(o)
        if o["_p"] is None:
            print(f'  {o["route"]}|{o["stage"]}: no position independent of the old bus-stand result, skipped', file=sys.stderr)
            continue
        by_name.setdefault(o["name_si"], []).append(o)
    groups = {}
    for nm, lst in by_name.items():
        cl = clusters(lst)
        for i, c in enumerate(cl):
            groups[(nm, i) if len(cl) > 1 else nm] = c
    print("terminal names", len(by_name), "groups", len(groups), "budget", budget_left("places_textsearch_pro"), file=sys.stderr)
    out = json.load(open(os.path.join(WORK, "occ_google.json")))
    for k in redo:
        if (out.get(k) or {}).get("via") == "terminal_bus_stand":
            del out[k]
    stats = collections.Counter()

    def solve(item):
        gk, lst = item
        nm = gk[0] if isinstance(gk, tuple) else gk
        core = parse_stop(nm)[0]
        en = EXONYM.get(core) or romanise(core)
        # reference position: first occurrence of the group (one search per name and place)
        ref = lst[0]["_p"]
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
            near = [o for o in lst if hav(loc, tuple(o["_p"])) / 1000 <= max(5.0, o.get("uncert_km", 0))]
            if not near:
                continue
            dist = min(hav(loc, tuple(o["_p"])) for o in near) / 1000
            name = p.get("displayName", {}).get("text", "")
            a, b = key_lat(en), key_lat(name)
            ok = a and a in b or fuzz.partial_ratio(a, b) >= 85 if a and b else False
            if not ok:
                continue
            sc = (1.0 if "bus_station" in types else 0.6) - dist / 10 + (0.3 if re.search(r"(central|main|bus stand|bus station)", name.lower()) else 0)
            if best is None or sc > best[0]:
                best = (sc, p, loc, dist, near)
        if not best:
            return gk, None, "not_found"
        _, p, loc, dist, near = best
        return gk, {"src": "google_places", "lat": loc[0], "lon": loc[1], "raw_lat": loc[0], "raw_lon": loc[1],
                    "name": p.get("displayName", {}).get("text", ""), "place_id": p.get("id"), "types": p.get("types", [])[:6],
                    "address": p.get("formattedAddress", ""), "cat": "google:bus_station", "sim": 0.95, "compat": 0.5,
                    "off_m": 0, "d_exp_km": round(dist, 2), "via": "terminal_bus_stand",
                    "query": f"{en} bus stand", "pass": "terminal", "n_results": len(d.get("places", [])),
                    "search_center": [round(ref[0], 5), round(ref[1], 5)], "search_radius_km": 8.0,
                    "_keys": [f'{o["route"]}|{o["stage"]}' for o in near]}, "found"

    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        for gk, res, st in ex.map(solve, groups.items()):
            stats[st] += 1
            if res:
                keys = res.pop("_keys")
                stats["occurrences_given"] += len(keys)
                stats["occurrences_too_far"] += len(groups[gk]) - len(keys)
                for k in keys:
                    out[k] = res
                if redo:
                    print(f"  {gk}: {res['name']} {res['lat']:.5f},{res['lon']:.5f} -> {', '.join(keys)}", file=sys.stderr)
            elif redo:
                print(f"  {gk}: no bus stand found near {groups[gk][0]['_p']} ({st})", file=sys.stderr)
    json.dump(out, open(os.path.join(WORK, "occ_google.json"), "w"), ensure_ascii=False)
    print(dict(stats), "budget left", budget_left("places_textsearch_pro"))


if __name__ == "__main__":
    main()
