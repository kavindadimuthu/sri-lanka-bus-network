#!/usr/bin/env python3
"""Decision log: why every route stop, stop and route looks the way it does.

Called by build_dataset.py; export_dataset.py writes the tables to dataset/provenance/:

  route_stop_decisions.csv  one row per route stop: the candidate that was accepted (and how it was searched for),
                            candidates that were refused and why, positions borrowed from other routes, the
                            neighbours an estimated position was placed between, and the stop it was merged into
  stop_decisions.csv        one row per stop: which route appearance it takes its position from, where its English
                            name came from, and the nearest other stop with the same name that was kept separate
  stop_merges.csv           every pair of route appearances joined into one stop, with distance and rule
  route_decisions.csv       one row per route: source pages joined, how the route number was read, how the road
                            shape was drawn

Google search text is saved by the Google scripts from release 2026.07.06-r2 on. For results saved before that it
is rebuilt here from the search group (work/google_groups_pass*.json) with the same function the search used;
`search_query_note` says which.
"""
import collections, json, os
from common import WORK, hav
from sinhala_text import parse_stop, romanise

FOUND_BY = {
    "places_textsearch_legacy": "Google Places text search (Sinhala name)",
    "geocoding": "Google Geocoding (English transliteration)",
    "places_textsearch_pro": "Google Places text search (English transliteration)",
    "nearby_search_pro": "Google Places nearby search (places listed around the expected position)",
    "terminal_bus_stand": "Google Places text search for the town's bus stand",
}
LAYER_FOUND_BY = {
    "osm_route_match": "OpenStreetMap matching along the route (best-scoring sequence in stage order)",
    "osm_local": "OpenStreetMap relaxed match near the estimated position on the route's road",
    "google_pin": "Google bus-stop pin with the same name, from saved Places results (no extra search)",
}
DECISION = {"anchor": "matched", "adopted": "borrowed_from_other_route", "interpolated": "estimated_between_neighbours",
            "extrapolated": "estimated_beyond_last_found_stop", "none": "not_located"}


def _key(o):
    return f'{o["route"]}|{o["stage"]}'


def _cand_id(a):
    if not a:
        return ""
    if a.get("place_id"):
        return f'google:{a["place_id"]}'
    if a.get("id") is not None:
        t = {"n": "node", "w": "way", "r": "relation", "a": "way_or_relation"}.get(a.get("type"), a.get("type"))
        return f'osm:{t}/{a["id"]}'
    return ""


def _google_groups():
    """route|stage -> (pass label, group) from the text-search passes"""
    out = {}
    for k in (1, 2, 3):
        p = os.path.join(WORK, f"google_groups_pass{k}.json")
        if os.path.exists(p):
            for g in json.load(open(p)):
                for m in g["members"]:
                    out.setdefault(m, (f"text_search_pass{k}", g))
    return out


def _search(a, key, groups, exonym, name_si):
    """(pass, query, center, radius, note) for a Google candidate"""
    if a.get("query") is not None:
        return a.get("pass", ""), a["query"], a.get("search_center"), a.get("search_radius_km"), "saved at search time"
    via = a.get("via")
    if via in ("places_textsearch_legacy", "geocoding", "places_textsearch_pro") and key in groups:
        import locate_google as LG
        ps, g = groups[key]
        return ps, LG.query_text(g, via), [round(g["pos"][0], 5), round(g["pos"][1], 5)], round(g["radius_km"], 2), \
            "rebuilt from the saved search group"
    if via == "terminal_bus_stand":
        core = parse_stop(name_si)[0]
        return "terminal", f"{exonym.get(core) or romanise(core)} bus stand", None, 8.0, "rebuilt from the search rule"
    if via == "nearby_search_pro":
        return "nearby", "", None, None, "nearby search lists places by type, no search text"
    return "", "", None, None, ""


def build(occ, occ_stop, rows, merge_edges, routes, route_rows, shape_info, exonym):
    groups = _google_groups()
    by_key = {_key(o): o for o in occ}
    stop_by_id = {r["stop_id"]: r for r in rows}
    rep_of_stop = {r["stop_id"]: r["_rep"] for r in rows}

    # ---- route stop decisions
    rsd = []
    for i, o in enumerate(occ):
        sid = occ_stop.get(i)
        st = stop_by_id.get(sid, {})
        geo = o.get("geo", "none")
        a = o.get("anchor") if geo in ("anchor", "adopted") else None
        src_o = by_key.get(o.get("adopted_from")) if geo == "adopted" else o
        layer = (src_o or {}).get("anchor_layer") if a else ""
        found_by = (FOUND_BY.get(a.get("via"), "Google") if layer == "google" else LAYER_FOUND_BY.get(layer, "")) if a else ""
        ps = q = note = ""
        center, radius = None, None
        if a and layer == "google":
            ps, q, center, radius, note = _search(a, _key(src_o), groups, exonym, src_o["name_si"])
        elif a and layer == "google_pin":
            rp = a.get("replaced") or {}
            what = {"weak": "a village/area centre or road", "place": "a matched place", "estimate": "an estimate"}.get(rp.get("kind"), "")
            ps, note = "bus_stop_pin", f"pin {rp.get('dist_km')} km from the earlier position ({what}" + (f": {rp['name']}" if rp.get("name") else "") + ")"
        osm = o.get("osm")
        rej = o.get("rej_log", [])
        rep_i = rep_of_stop.get(sid)
        rsd.append({
            "route_id": o["route"], "stage": o["stage"], "stop_id": sid or "", "name_si_source": o["name_si_source"],
            "decision": DECISION.get(geo, "not_located"),
            "row_loc_method": o.get("method", ""), "row_confidence": o.get("conf"),
            "candidate_layer": layer or "", "found_by": found_by,
            "candidate_id": _cand_id(a), "candidate_name": (a or {}).get("name", ""),
            "candidate_name_score": (a or {}).get("sim"), "candidate_road_offset_m": (a or {}).get("off_m", o.get("snap_m") if a else None),
            "candidate_dist_from_expected_km": (a or {}).get("d_exp_km"),
            "search_pass": ps, "search_query": q, "search_query_note": note,
            "search_center_lat": center[0] if center else None, "search_center_lon": center[1] if center else None,
            "search_radius_km": radius,
            "osm_route_match_id": _cand_id(osm), "osm_route_match_name": (osm or {}).get("name", ""),
            "osm_route_match_score": (osm or {}).get("sim"), "osm_candidates_considered": o.get("n_cands"),
            "n_rejected": len(rej),
            "rejected_candidates": " | ".join(f'{r.get("name") or "?"} [{r.get("id") or r.get("src")}] {r["reason"]}: {r["detail"]}'
                                              for r in rej),
            "placed_by_projection_detour": bool(o.get("spur")) if a and geo == "anchor" else None,
            "borrowed_from": o.get("adopted_from", ""), "borrowed_dist_m": o.get("adopted_dist_m"),
            "estimated_between_stages": "-".join(map(str, o["bracket"])) if geo == "interpolated" and o.get("bracket") else "",
            "estimated_from_stage": o.get("ref_stage") if geo == "extrapolated" else None,
            "reestimated_after_borrowing": bool(o.get("reestimated")),
            "stop_representative": _key(occ[rep_i]) if rep_i is not None else "",
            "is_stop_representative": rep_i == i,
            "dist_to_stop_m": round(hav(o["pos"], (st["lat"], st["lon"]))) if "pos" in o and st.get("lat") is not None else None,
            "manual_review": o.get("manual_review", ""),
        })

    # ---- merges
    merges = []
    for a, b, d, rule in merge_edges:
        sa, sb = occ_stop.get(a, ""), occ_stop.get(b, "")
        merges.append({"stop_id": sa if sa == sb else f"{sa}/{sb}", "appearance_a": _key(occ[a]), "appearance_b": _key(occ[b]),
                       "distance_m": d, "rule": rule if sa == sb else rule + " (undone by manual review)"})
    n_merge = collections.Counter(m["stop_id"] for m in merges if "undone" not in m["rule"])

    # ---- stop decisions (+ nearest same-name stop kept separate)
    by_name = collections.defaultdict(list)
    for r in rows:
        if r["lat"] is not None:
            by_name[r["name_si"]].append(r)
    nearest = {}
    for nm, lst in by_name.items():
        for r in lst:
            best = None
            for s in lst:
                if s is r:
                    continue
                if abs(s["lat"] - r["lat"]) > 0.5 or abs(s["lon"] - r["lon"]) > 0.5:
                    continue
                d = hav((r["lat"], r["lon"]), (s["lat"], s["lon"]))
                if best is None or d < best[0]:
                    best = (d, s["stop_id"])
            if best:
                nearest[r["stop_id"]] = best
    sd = []
    for r in rows:
        rep = occ[r["_rep"]]
        nb = nearest.get(r["stop_id"])
        sd.append({
            "stop_id": r["stop_id"], "name_si": r["name_si"], "stop_type": r["stop_type"],
            "core_name_si": parse_stop(r["name_si"])[0],
            "position_from": _key(rep),
            "position_from_reason": f'highest-confidence of {r["loc_n_occurrences"]} route appearance(s)'
            if r["loc_n_occurrences"] > 1 else "only route appearance",
            "n_route_appearances": r["loc_n_occurrences"], "n_merge_links": n_merge.get(r["stop_id"], 0),
            "name_en": r["name_en"], "name_en_source": r["_name_en_source"],
            "nearest_same_name_stop": nb[1] if nb else "", "nearest_same_name_dist_m": round(nb[0]) if nb else None,
            "manual_review": ";".join(r.get("_manual") or []), "review_status": r.get("review_status", ""),
        })

    # ---- route decisions
    rd = []
    rr = {r["route_id"]: r for r in route_rows}
    for code, r in routes.items():
        x = rr.get(code, {})
        si = shape_info.get(code, {})
        rd.append({
            "route_id": code, "source_pages": ";".join(map(str, r["pages"])), "n_pages_joined": len(r["pages"]),
            "route_number_read_by": r.get("code_rule", ""), "title_decoded_si": r["title"], "via_decoded_si": r["via"],
            "n_stages_listed": len(r["rows"]), "source_stage_gaps": x.get("source_stage_gaps"),
            "shape_method": "OSRM road route through the route's stops in stage order" if si.get("used", 0) >= 2 else "no shape",
            "shape_stops_used": si.get("used", 0), "shape_stops_left_out": si.get("left_out", 0),
            "shape_left_out_reason": "estimated beyond the last located stop (position too uncertain)" if si.get("left_out") else "",
            "leg_distance_outliers": si.get("outliers", 0),
        })
    return {"route_stop_decisions": rsd, "stop_decisions": sd, "stop_merges": merges, "route_decisions": rd}
