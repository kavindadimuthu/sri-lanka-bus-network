#!/usr/bin/env python3
"""Stage 3: Google refinement for stops that OSM could not locate (or located only roughly).

Work units = unique (stop name, ~area) groups. For each group, search near the stop's expected
on-road position (from stage 2) and accept a result only if it
  * lies within the search radius of the expected position,
  * lies on/near the route's road (<= 300 m from the route path, within the expected stretch),
  * has a matching name (Sinhala or romanised).
Order of services: Places Text Search (legacy, language=si) -> Geocoding (bounds) -> Text Search (New, Pro).
Every call goes through common.google(), which enforces the 90%-of-free-cap ledger.

Output: work/occ_google.json  {"route|stage": anchor}
"""
import json, os, sys, collections, math, re, urllib.parse, threading
import concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav, Line, google, BudgetExceeded, budget_left
from sinhala_text import parse_stop, romanise, key_si, key_lat, core_en, normalise_si
from rapidfuzz import fuzz

SI_RX = re.compile(r"[඀-෿]")
TYPE_PREF = {"bus_stand": {"bus_station", "transit_station"}, "depot": {"bus_station", "transit_station", "car_repair"},
             "school": {"school", "primary_school", "secondary_school", "university"},
             "religious": {"place_of_worship", "hindu_temple", "church", "mosque", "buddhist_temple"},
             "hospital": {"hospital", "doctor", "health"}, "police": {"police"}, "post_office": {"post_office"},
             "railway_station": {"train_station", "transit_station"}, "junction": {"transit_station", "bus_station", "route", "intersection"}}

PASS = os.path.splitext(os.environ.get("GGROUPS", "google_groups.json"))[0].replace("google_groups", "text_search").strip("_") or "text_search"
lock = threading.Lock()
stats = collections.Counter()


def name_score(core_si, cand_name):
    if not cand_name:
        return 0.0
    if SI_RX.search(cand_name):
        cc = parse_stop(normalise_si(cand_name))[0]
        a, b = key_si(core_si), key_si(cc)
        if not a or not b:
            return 0.0
        return max(fuzz.ratio(a, b), fuzz.partial_ratio(a, b) - 8 if min(len(a), len(b)) >= 4 else 0) / 100
    a, b = key_lat(romanise(core_si)), key_lat(core_en(cand_name))
    if len(a) < 3 or len(b) < 3:
        return 0.0
    return max(fuzz.ratio(a, b), fuzz.partial_ratio(a, b) - 10 if min(len(a), len(b)) >= 5 else 0) / 100 - 0.02


def check(c, g, paths):
    """validate candidate c {lat,lon,name,types} for group g -> score or None"""
    p = (c["lat"], c["lon"])
    d_exp = hav(p, g["pos"]) / 1000
    if d_exp > g["radius_km"]:
        return None
    # corridor: near at least one member route's path within the expected stretch
    best_off = None
    for (route, ch, unc) in g["members_ch"]:
        L = paths.get(route)
        if L is None or ch is None:
            continue
        pr = L.project(p, lo=max(0, ch - (unc + 2.5) * 1000), hi=ch + (unc + 2.5) * 1000)
        if pr and (best_off is None or pr[1] < best_off[1]):
            best_off = (route, pr[1], pr[0])
    corridor = 900 if g["stop_type"] in ("bus_stand", "depot", "railway_station", "hospital", "school", "religious", "police", "post_office", "military") else 400
    if best_off is None or best_off[1] > corridor:
        return None
    ns = name_score(g["core_si"], c.get("name", ""))
    for alt in c.get("alt_names", []):
        ns = max(ns, name_score(g["core_si"], alt))
    if ns < 0.78:
        return None
    tp = 0.25 if set(c.get("types", [])) & TYPE_PREF.get(g["stop_type"], set()) else 0
    score = 2 * ns + tp - best_off[1] / 600 - d_exp / max(2.0, g["radius_km"]) * 0.5
    proj = paths[best_off[0]].project(p, lo=max(0, best_off[2] - 50), hi=best_off[2] + 50)
    return {"score": round(score, 3), "sim": round(ns, 3), "off_m": round(best_off[1]), "d_exp_km": round(d_exp, 2), "compat": tp,
            "proj": proj[2] if proj else p}


def query_text(g, sku):
    """the exact text sent for a search group (also used to document older results in dataset/provenance/)"""
    if sku == "places_textsearch_legacy":
        return g["name_si"]
    if sku == "geocoding":
        return romanise(g["core_si"]) + ", Sri Lanka"
    if sku == "places_textsearch_pro":
        return romanise(g["core_si"]) + (" " + g["en_suffix"] if g.get("en_suffix") else "")
    return None


def q_textsearch_legacy(g):
    url = "https://maps.googleapis.com/maps/api/place/textsearch/json?" + urllib.parse.urlencode(
        {"query": query_text(g, "places_textsearch_legacy"), "location": f'{g["pos"][0]:.6f},{g["pos"][1]:.6f}',
         "radius": int(g["radius_km"] * 1000), "language": "si", "region": "lk"})
    d = google("places_textsearch_legacy", url)
    return [{"lat": r["geometry"]["location"]["lat"], "lon": r["geometry"]["location"]["lng"], "name": r.get("name", ""),
             "types": r.get("types", []), "place_id": r.get("place_id"), "address": r.get("formatted_address", ""),
             "src": "google_places"} for r in d.get("results", [])]


def q_geocode(g):
    span = max(0.02, g["radius_km"] / 111)
    lat, lon = g["pos"]
    url = "https://maps.googleapis.com/maps/api/geocode/json?" + urllib.parse.urlencode(
        {"address": query_text(g, "geocoding"), "bounds": f"{lat-span},{lon-span}|{lat+span},{lon+span}",
         "language": "en", "region": "lk"})
    d = google("geocoding", url)
    out = []
    for r in d.get("results", []):
        if set(r.get("types", [])) & {"country", "administrative_area_level_1", "administrative_area_level_2"}:
            continue
        comps = r.get("address_components", [])
        out.append({"lat": r["geometry"]["location"]["lat"], "lon": r["geometry"]["location"]["lng"],
                    "name": comps[0]["long_name"] if comps else "", "alt_names": [c["long_name"] for c in comps[:3]],
                    "types": r.get("types", []), "place_id": r.get("place_id"), "address": r.get("formatted_address", ""),
                    "src": "google_geocode", "partial": r.get("partial_match", False)})
    return out


def q_textsearch_new(g):
    q = query_text(g, "places_textsearch_pro")
    body = {"textQuery": q, "languageCode": "en", "regionCode": "lk",
            "locationBias": {"circle": {"center": {"latitude": g["pos"][0], "longitude": g["pos"][1]},
                                        "radius": min(50000.0, g["radius_km"] * 1000)}}}
    d = google("places_textsearch_pro", "https://places.googleapis.com/v1/places:searchText", data=body,
               fieldmask="places.id,places.displayName,places.location,places.types,places.formattedAddress")
    return [{"lat": p["location"]["latitude"], "lon": p["location"]["longitude"],
             "name": p.get("displayName", {}).get("text", ""), "types": p.get("types", []), "place_id": p.get("id"),
             "address": p.get("formattedAddress", ""), "src": "google_places"} for p in d.get("places", [])]


def solve(g, paths):
    tried = []
    for fn, sku in ((q_textsearch_legacy, "places_textsearch_legacy"), (q_geocode, "geocoding"),
                    (q_textsearch_new, "places_textsearch_pro")):
        if fn is q_textsearch_new and tried and tried[-1] == "places_textsearch_legacy_ok":
            pass
        try:
            res = fn(g)
        except BudgetExceeded:
            with lock:
                stats["budget_skip_" + sku] += 1
            continue
        except Exception as e:  # network etc.
            with lock:
                stats["error"] += 1
            continue
        best = None
        for c in res:
            v = check(c, g, paths)
            if v and (best is None or v["score"] > best[1]["score"]):
                best = (c, v)
        tried.append(sku)
        if best:
            c, v = best
            with lock:
                stats["found_" + sku] += 1
            return {"src": c["src"], "lat": v["proj"][0], "lon": v["proj"][1], "raw_lat": c["lat"], "raw_lon": c["lon"], "name": c["name"], "place_id": c.get("place_id"),
                    "types": c.get("types", [])[:6], "address": c.get("address", ""), "cat": "google:" + (c.get("types") or ["?"])[0],
                    "sim": v["sim"], "compat": v["compat"], "off_m": v["off_m"], "d_exp_km": v["d_exp_km"], "via": sku,
                    "query": query_text(g, sku), "pass": PASS, "searched": tried[:], "n_results": len(res),
                    "search_center": [round(g["pos"][0], 5), round(g["pos"][1], 5)], "search_radius_km": round(g["radius_km"], 2)}
        # geocode is only worth trying when text search gave nothing usable; new text search last
    with lock:
        stats["not_found"] += 1
    return None


def main():
    occ = json.load(open(os.path.join(WORK, "occ_geo.json")))
    paths = {k: Line([tuple(p) for p in v]) for k, v in json.load(open(os.path.join(WORK, "route_paths.json"))).items()}
    TYPE_OK = {"bus_stand": {"bus_station", "bus_stop"}, "school": {"poi:school", "poi:college", "poi:university"},
               "religious": {"poi:place_of_worship"}, "hospital": {"poi:hospital", "poi:clinic"}, "depot": {"bus_station"},
               "railway_station": {"railway_station"}, "police": {"poi:police"}, "post_office": {"poi:post_office"},
               "military": {"poi:military"}}

    def reason(o):
        if o["stop_type"] == "km_post":
            return None
        if o["geo"] in ("interpolated", "extrapolated"):
            return "unlocated"
        if o["geo"] == "anchor":
            if o.get("resid_km", 0) > 1.2:
                return "suspicious"
            t, c = o["stop_type"], o["anchor"].get("cat", "")
            if t in TYPE_OK and c not in TYPE_OK[t]:
                return "type_mismatch"
            if c.startswith("place") and (o["stage"] == 0):
                return "terminal_centroid"
        return None

    # ---- group occurrences: same normalised name, positions within ~3 km (single linkage)
    cand = [o for o in occ if reason(o) and "pos" in o]
    prev_out = {}
    if os.environ.get("ONLY_NEW"):
        tried = set()
        for f in os.environ["ONLY_NEW"].split(","):
            for g in json.load(open(os.path.join(WORK, f))):
                tried.update(g["members"])
        cand = [o for o in cand if f'{o["route"]}|{o["stage"]}' not in tried and o["geo"] != "anchor"]
        prev_out = json.load(open(os.path.join(WORK, "occ_google.json")))
        print("new candidates", len(cand), file=sys.stderr)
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
            # expected position: prefer the most certain member
            cl.sort(key=lambda o: o.get("uncert_km", 0.3))
            ref = cl[0]
            unc = ref.get("uncert_km", 0.6)
            core, typ, en_suf = parse_stop(nm)
            groups.append({"name_si": nm, "core_si": core, "stop_type": typ, "en_suffix": en_suf, "pos": tuple(ref["pos"]),
                           "radius_km": max(1.5, min(8.0, unc * 1.6 + 0.8)),
                           "members": [f'{o["route"]}|{o["stage"]}' for o in cl],
                           "members_ch": [(o["route"], o.get("ch"), o.get("uncert_km", 0.6)) for o in cl],
                           "priority": min({"unlocated": 0, "terminal_centroid": 1, "type_mismatch": 2, "suspicious": 3}[reason(o)] for o in cl),
                           "n_occ": len(cl)})
    groups.sort(key=lambda g: (g["priority"], -g["n_occ"]))
    if os.environ.get("LIMIT"):
        import random; random.seed(1); groups = random.sample(groups, int(os.environ["LIMIT"]))
    print("groups", len(groups), collections.Counter(g["priority"] for g in groups), file=sys.stderr)
    print("budget", {k: budget_left(k) for k in ("places_textsearch_legacy", "geocoding", "places_textsearch_pro")}, file=sys.stderr)

    out = dict(prev_out)
    done = 0
    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        futs = {ex.submit(solve, g, paths): g for g in groups}
        for f in cf.as_completed(futs):
            g = futs[f]
            res = f.result()
            done += 1
            if res:
                res["group_size"] = g["n_occ"]
                for m in g["members"]:
                    out[m] = res
            if done % 250 == 0:
                print(done, dict(stats), file=sys.stderr)
                json.dump(out, open(os.path.join(WORK, os.environ.get("GOUT", "occ_google.json")), "w"), ensure_ascii=False)
    json.dump(out, open(os.path.join(WORK, os.environ.get("GOUT", "occ_google.json")), "w"), ensure_ascii=False)
    json.dump(groups, open(os.path.join(WORK, os.environ.get("GGROUPS", "google_groups.json")), "w"), ensure_ascii=False)
    print("done", dict(stats), "occurrences resolved", len(out))
    print("budget left", {k: budget_left(k) for k in ("places_textsearch_legacy", "geocoding", "places_textsearch_pro")})


if __name__ == "__main__":
    main()
