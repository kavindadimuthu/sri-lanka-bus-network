#!/usr/bin/env python3
"""Stage 2: per route, build the road path through located stops (anchors), reject inconsistent
anchors, put anchors on the road, and estimate an on-road position for every unlocated stage.

Input : work/occ.json (+ optional work/occ_google.json overrides from stage 3; with USE_LOCAL also
        work/occ_local.json and work/occ_pins.json, the Google bus-stop pins from locate_pins.py)
Output: work/occ_geo.json, work/route_paths.json
"""
import json, os, sys, collections, math, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav, Line, osrm_route

KM_ROAD_PER_STAGE = 1.9
# Geocoding answers that are only an area centre (village, GN/DS division, neighbourhood) or a road cannot place a
# named facility (junction, school, office, temple ...): they are refused for those stops so a better source can win
AREA_TYPES = {"locality", "sublocality", "sublocality_level_1", "neighborhood", "administrative_area_level_3",
              "administrative_area_level_4", "route"}
PLACE_NAME_TYPES = {"locality", "town"}


def weak_geocode(a, o):
    """reason text when a Geocoding answer cannot place this named facility, else None"""
    if a.get("src") != "google_geocode" or o["stop_type"] in PLACE_NAME_TYPES:
        return None
    area = set(a.get("types", [])) & AREA_TYPES
    if area:
        return f"Geocoding returned only an area centre or a road ({', '.join(sorted(area))}), not the named {o['stop_type']}"
    # an establishment matched only through its address (e.g. a guesthouse called "A2" in Mahalewaya)
    from rapidfuzz import fuzz
    from sinhala_text import match_key, romanise, expand_abbr_si
    mine = match_key(romanise(expand_abbr_si(o["core_si"])))[0]
    theirs = match_key(a.get("name") or "")[0]
    if mine and (len(theirs) < 3 or fuzz.partial_ratio(mine, theirs) < 85):
        return f"Geocoding returned '{a.get('name')}', a place in that area whose own name does not match"
    return None


def leg_bad(leg_km, gap):
    return (leg_km > 4.2 * gap + 4.0 or (gap == 1 and leg_km < 0.10) or (2 <= gap and leg_km < 0.15 * gap))


def anchor_strength(o):
    a = o["anchor"]
    s = a.get("sim", 0.9) * 2 + a.get("compat", 0)
    if a["src"] in ("google_places", "google_geocode"):
        s += 0.3
    return s


def log_rejection(o, reason, detail):
    """keep every refused candidate with its reason (published in dataset/provenance/)"""
    a = o["anchor"]
    o.setdefault("rej_log", []).append({
        "layer": o.get("anchor_layer"), "src": a.get("src"), "id": a.get("place_id") or (f'{a.get("type")}/{a.get("id")}' if a.get("id") else None),
        "name": a.get("name"), "reason": reason, "detail": detail})


def process(route_occ, _depth=0):
    occ = sorted(route_occ, key=lambda o: o["stage"])
    anchors = [o for o in occ if o.get("anchor")]
    flags = collections.Counter()
    # ---- iterative rejection of inconsistent anchors
    for it in range(60):
        if len(anchors) < 2:
            break
        r = osrm_route([(o["anchor"]["lat"], o["anchor"]["lon"]) for o in anchors], overview="false")
        if r is None:
            break
        bad = []
        for k, leg in enumerate(r["legs"]):
            gap = anchors[k + 1]["stage"] - anchors[k]["stage"]
            if leg_bad(leg / 1000, gap):
                bad.append(k)
        # spur check: anchor whose removal shortens the path a lot relative to its stage gaps
        if not bad:
            break
        # for each bad leg, drop the weaker endpoint (never drop both in one go)
        drop = {}
        for k in bad:
            a, b = anchors[k], anchors[k + 1]
            weak, other = (a, b) if anchor_strength(a) < anchor_strength(b) else (b, a)
            if id(weak) not in drop:
                drop[id(weak)] = (f"road distance {r['legs'][k] / 1000:.1f} km to stage {other['stage']} does not fit "
                                  f"{abs(b['stage'] - a['stage'])} fare stage(s); the other end was the stronger match")
        for o in anchors:
            if id(o) in drop:
                log_rejection(o, "leg_distance", drop[id(o)])
                o["rejected"] = o.pop("anchor"); flags["rejected_anchor"] += 1
        anchors = [o for o in anchors if o.get("anchor")]
    # ---- spur removal: anchors that make the road path detour
    if len(anchors) >= 3:
        pts = [(o["anchor"]["lat"], o["anchor"]["lon"]) for o in anchors]
        r = osrm_route(pts, overview="false")
        if r:
            legs = r["legs"]
            for k in range(1, len(anchors) - 1):
                a_ = anchors[k]["anchor"]
                # buses do turn into bus stands: OSM stops/stations and Google bus stations are never detours
                if (a_.get("cat") in ("bus_stop", "bus_station", "google:bus_station") or "bus_station" in a_.get("types", [])
                        or re.search(r"bus (stand|station|terminal)|central bus", (a_.get("name") or "").lower())):
                    continue
                direct = osrm_route([pts[k - 1], pts[k + 1]], overview="false")
                if direct and legs[k - 1] + legs[k] - direct["distance"] > 600 + 0.25 * direct["distance"]:
                    anchors[k]["spur"] = True; flags["spur"] += 1
    # ---- road path through non-spur anchors
    core = [o for o in anchors if not o.get("spur")]
    path = None
    if len(core) >= 2:
        r = osrm_route([(o["anchor"]["lat"], o["anchor"]["lon"]) for o in core], overview="full")
        if r:
            path = Line(r["geom"])
            ch = 0.0
            for k, o in enumerate(core):
                if k:
                    ch += r["legs"][k - 1]
                o["ch"] = ch
                o["pos"] = r["snapped"][k]
                o["snap_m"] = round(r["snap_dist"][k])
            # spur anchors: project onto the path between neighbours
            for o in anchors:
                if o.get("spur"):
                    prev = max([c for c in core if c["stage"] < o["stage"]], key=lambda c: c["stage"], default=None)
                    nxt = min([c for c in core if c["stage"] > o["stage"]], key=lambda c: c["stage"], default=None)
                    lo = prev["ch"] if prev else 0
                    hi = nxt["ch"] if nxt else path.length
                    pr = path.project((o["anchor"]["lat"], o["anchor"]["lon"]), lo=lo, hi=hi)
                    if pr:
                        o["ch"], o["snap_m"], o["pos"] = pr[0], round(pr[1]), pr[2]
    elif len(core) == 1:
        o = core[0]; o["ch"] = 0.0; o["pos"] = (o["anchor"]["lat"], o["anchor"]["lon"]); o["snap_m"] = 0
    # ---- interpolate unlocated stages between anchors (stage-linear along the road)
    located = [o for o in occ if o.get("anchor") and "ch" in o]
    located.sort(key=lambda o: o["stage"])
    # stage-distance residual of each anchor w.r.t. its neighbours (NTC stages ~2 km of road)
    for k in range(len(located)):
        p_ = located[k - 1] if k > 0 else None
        n_ = located[k + 1] if k + 1 < len(located) else None
        if p_ and n_:
            t = (located[k]["stage"] - p_["stage"]) / (n_["stage"] - p_["stage"])
            exp = p_["ch"] + t * (n_["ch"] - p_["ch"])
            located[k]["resid_km"] = round(abs(located[k]["ch"] - exp) / 1000, 2)
            located[k]["resid_two_sided"] = True
        elif p_ or n_:
            ref = p_ or n_
            exp = ref["ch"] + (located[k]["stage"] - ref["stage"]) * KM_ROAD_PER_STAGE * 1000
            located[k]["resid_km"] = round(max(0.0, abs(located[k]["ch"] - exp) / 1000 - 1.0), 2)
    for o in occ:
        if o.get("anchor") and "ch" in o:
            o["geo"] = "anchor"
            continue
        prev = max([c for c in located if c["stage"] < o["stage"]], key=lambda c: c["stage"], default=None)
        nxt = min([c for c in located if c["stage"] > o["stage"]], key=lambda c: c["stage"], default=None)
        if path and prev and nxt:
            t = (o["stage"] - prev["stage"]) / (nxt["stage"] - prev["stage"])
            o["ch"] = prev["ch"] + t * (nxt["ch"] - prev["ch"])
            o["pos"] = path.at(o["ch"])
            o["geo"] = "interpolated"
            o["uncert_km"] = round(min(o["stage"] - prev["stage"], nxt["stage"] - o["stage"]) * 0.9 + 0.5, 2)
            o["bracket"] = [prev["stage"], nxt["stage"]]
        elif path and (prev or nxt):
            # beyond the first/last anchor: extrapolate along the road direction is unsafe -> keep a rough estimate
            ref = prev or nxt
            o["geo"] = "extrapolated"
            o["pos"] = ref["pos"]
            o["uncert_km"] = round(abs(o["stage"] - ref["stage"]) * KM_ROAD_PER_STAGE + 1, 2)
            o["ref_stage"] = ref["stage"]
        else:
            o["geo"] = "none"
    # reject anchors far off the stage-distance trend (likely wrong matches) and rebuild once
    if _depth < 2:
        bad = [o for o in occ if o.get("geo") == "anchor" and o.get("resid_km", 0) > 2.5 and o.get("resid_two_sided")
               and o["anchor"].get("cat") not in ("bus_stop", "bus_station")]
        if bad:
            for o in bad:
                log_rejection(o, "stage_residual", f"{o['resid_km']:.1f} km off the position its stage number predicts "
                                                    f"from the located stops before and after it")
                o["rejected"] = o.pop("anchor")
            for o in occ:
                for k in ("ch", "pos", "geo", "uncert_km", "bracket", "ref_stage", "snap_m", "resid_km", "spur", "resid_two_sided"):
                    o.pop(k, None)
            occ2, fl2, pts2 = process(occ, _depth + 1)
            fl2["resid_rejected"] += len(bad)
            fl2.update(flags)
            return occ2, fl2, pts2
    return occ, flags, (path.pts if path else None)


def main():
    occ = json.load(open(os.path.join(WORK, "occ.json")))
    gpath = os.path.join(WORK, "occ_google.json")
    google = json.load(open(gpath)) if os.path.exists(gpath) else {}
    lpath = os.path.join(WORK, "occ_local.json")
    local = json.load(open(lpath)) if (os.path.exists(lpath) and os.environ.get("USE_LOCAL")) else {}
    ppath = os.path.join(WORK, "occ_pins.json")
    pins = json.load(open(ppath)) if (os.path.exists(ppath) and os.environ.get("USE_LOCAL")) else {}
    n_weak = 0
    by = collections.defaultdict(list)
    for o in occ:
        for k in ("anchor", "rejected", "spur", "ch", "pos", "geo", "uncert_km", "bracket", "ref_stage", "snap_m", "resid_km",
                  "resid_two_sided", "rej_log", "anchor_layer"):
            o.pop(k, None)
        gk = f'{o["route"]}|{o["stage"]}'
        # one candidate per stage, by priority: Google bus-stop pin > Google result > relaxed local OSM match >
        # OSM route matching. A Geocoding area/road answer for a named facility is refused (kept in the log).
        g = google.get(gk)
        why = weak_geocode(g, o) if g else None
        if why:
            o.setdefault("rej_log", []).append({
                "layer": "google", "src": g.get("src"), "id": g.get("place_id"), "name": g.get("name"),
                "reason": "weak_geocode", "detail": why})
            google_ok = False; n_weak += 1
        else:
            google_ok = g is not None
        if gk in pins:
            o["anchor"], o["anchor_layer"] = pins[gk], "google_pin"
        elif google_ok:
            o["anchor"], o["anchor_layer"] = google[gk], "google"
        elif gk in local:
            o["anchor"], o["anchor_layer"] = local[gk], "osm_local"
        elif "osm" in o:
            a = dict(o["osm"]); a["src"] = "osm"
            o["anchor"], o["anchor_layer"] = a, "osm_route_match"
        by[o["route"]].append(o)
    import concurrent.futures as cf
    out, paths, flags = [], {}, collections.Counter()
    with cf.ThreadPoolExecutor(max_workers=12) as ex:
        for code, (res, fl, pts) in zip(by.keys(), ex.map(process, by.values())):
            out.extend(res); flags.update(fl)
            if pts:
                paths[code] = [[round(p[0], 6), round(p[1], 6)] for p in pts]
    json.dump(out, open(os.path.join(WORK, "occ_geo.json"), "w"), ensure_ascii=False)
    json.dump(paths, open(os.path.join(WORK, "route_paths.json"), "w"))
    c = collections.Counter(o["geo"] for o in out)
    print(dict(c), dict(flags), "routes with path", len(paths), "| pins offered", len(pins),
          "| weak geocodes refused", n_weak)


if __name__ == "__main__":
    main()
