#!/usr/bin/env python3
"""Stage 3c: Google Places Nearby Search (New) for stops still unlocated: list transit stops (or schools,
temples, ... for typed stops) around the expected on-road position and accept a name match (>=0.78)
that is on the route's road. Results are added to work/occ_google.json.
"""
import json, os, sys, collections
import concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav, Line, google, BudgetExceeded, budget_left
from sinhala_text import parse_stop
import locate_google as LG

TYPES = {"school": ["school", "primary_school", "secondary_school"], "religious": ["place_of_worship", "buddhist_temple", "hindu_temple", "church", "mosque"],
         "hospital": ["hospital"], "police": ["police"], "post_office": ["post_office"], "railway_station": ["train_station"]}
TRANSIT = ["bus_stop", "bus_station", "transit_station", "transit_depot"]


def nearby(g):
    types = TRANSIT if os.environ.get("REFINE_PLACES") else TYPES.get(g["stop_type"], TRANSIT)
    body = {"includedTypes": types, "maxResultCount": 20, "languageCode": "si", "rankPreference": "DISTANCE",
            "locationRestriction": {"circle": {"center": {"latitude": g["pos"][0], "longitude": g["pos"][1]},
                                               "radius": float(min(3000, max(800, g["radius_km"] * 700)))}}}
    d = google("nearby_search_pro", "https://places.googleapis.com/v1/places:searchNearby", data=body,
               fieldmask="places.id,places.displayName,places.location,places.types,places.formattedAddress")
    return [{"lat": p["location"]["latitude"], "lon": p["location"]["longitude"], "name": p.get("displayName", {}).get("text", ""),
             "types": p.get("types", []), "place_id": p.get("id"), "address": p.get("formattedAddress", ""), "src": "google_places"}
            for p in d.get("places", [])]


def main():
    occ = json.load(open(os.path.join(WORK, "occ_geo.json")))
    paths = {k: Line([tuple(p) for p in v]) for k, v in json.load(open(os.path.join(WORK, "route_paths.json"))).items()}
    if os.environ.get("REFINE_PLACES"):
        # upgrade OSM village/town-centre matches to an actual transit stop with the same name
        cand = [o for o in occ if o["geo"] == "anchor" and o["anchor"].get("src") == "osm" and o["anchor"].get("cat", "").startswith("place")
                and o["stop_type"] in ("locality", "junction", "town", "bus_stand") and "pos" in o]
        for o in cand:
            o["uncert_km"] = 0.6
    else:
        cand = [o for o in occ if o["geo"] in ("interpolated", "extrapolated") and o["stop_type"] not in ("km_post", "culvert", "bend", "road") and "pos" in o]
    byname = collections.defaultdict(list)
    for o in cand:
        byname[o["name_si"]].append(o)
    groups = []
    for nm, lst in byname.items():
        clusters = []
        for o in lst:
            for cl in clusters:
                if any(hav(o["pos"], x["pos"]) < 3000 for x in cl):
                    cl.append(o); break
            else:
                clusters.append([o])
        for cl in clusters:
            cl.sort(key=lambda o: o.get("uncert_km", 0.6))
            ref = cl[0]
            core, typ, en = parse_stop(nm)
            groups.append({"name_si": nm, "core_si": core, "stop_type": typ, "en_suffix": en, "pos": tuple(ref["pos"]),
                           "radius_km": max(1.2, min(4.0, ref.get("uncert_km", 0.6) * 1.4 + 0.6)),
                           "members": [f'{o["route"]}|{o["stage"]}' for o in cl],
                           "members_ch": [(o["route"], o.get("ch"), o.get("uncert_km", 0.6)) for o in cl], "n_occ": len(cl)})
    groups.sort(key=lambda g: -g["n_occ"])
    print("groups", len(groups), "budget", budget_left("nearby_search_pro"), file=sys.stderr)
    out = json.load(open(os.path.join(WORK, "occ_google.json")))
    stats = collections.Counter()

    def solve(g):
        try:
            res = nearby(g)
        except BudgetExceeded:
            return "budget", None
        except Exception:
            return "error", None
        best = None
        for c in res:
            v = LG.check(c, g, paths)
            if v and (best is None or v["score"] > best[1]["score"]):
                best = (c, v)
        if os.environ.get("REFINE_PLACES") and best and not (set(best[0]["types"]) & {"bus_stop", "bus_station", "transit_station", "transit_depot"}):
            best = None
        if not best:
            return "not_found", None
        c, v = best
        return "found", {"src": "google_places", "lat": v["proj"][0], "lon": v["proj"][1], "raw_lat": c["lat"], "raw_lon": c["lon"],
                         "name": c["name"], "place_id": c.get("place_id"), "types": c["types"][:6], "address": c.get("address", ""),
                         "cat": "google:" + (c["types"] or ["?"])[0], "sim": v["sim"], "compat": v["compat"], "off_m": v["off_m"],
                         "d_exp_km": v["d_exp_km"], "via": "nearby_search_pro",
                         "query": "nearby places of type " + ",".join(TRANSIT if os.environ.get("REFINE_PLACES") else TYPES.get(g["stop_type"], TRANSIT)),
                         "pass": "nearby_refine_place" if os.environ.get("REFINE_PLACES") else "nearby", "n_results": len(res),
                         "search_center": [round(g["pos"][0], 5), round(g["pos"][1], 5)],
                         "search_radius_km": round(min(3000, max(800, g["radius_km"] * 700)) / 1000, 2)}

    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        for g, (st, res) in zip(groups, ex.map(solve, groups)):
            stats[st] += 1
            if res:
                res["group_size"] = g["n_occ"]
                for m in g["members"]:
                    out[m] = res
    json.dump(out, open(os.path.join(WORK, "occ_google.json"), "w"), ensure_ascii=False)
    print(dict(stats), "budget left", budget_left("nearby_search_pro"))


if __name__ == "__main__":
    main()
