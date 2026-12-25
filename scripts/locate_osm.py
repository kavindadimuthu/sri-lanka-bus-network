#!/usr/bin/env python3
"""Stage 1 of stop location: match every route stage to OpenStreetMap features.

For each route, candidates for each stage come from OSM features whose name matches the stop's core
name (Sinhala name:si match, or romanised match against name/name:en). A Viterbi search then picks at
most one candidate per stage so that chosen stops keep route order and consecutive chosen stops are a
plausible straight-line distance apart for their stage gap (NTC fare stages are ~1-3 km of road).

Output: work/occ.json - one record per (route, stage) with the chosen OSM candidate (or none).
"""
import json, math, os, sys, collections, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav
from thibus import decode
from sinhala_text import normalise_si, parse_stop, romanise, key_si, key_lat, core_en
from rapidfuzz import process, fuzz

SI_RX = re.compile(r"[඀-෿]")

TYPE_COMPAT = {
    "bus_stand": {"bus_station": 0.8, "bus_stop": 0.3},
    "depot": {"bus_station": 0.3, "bus_stop": 0.2},
    "railway_station": {"railway_station": 0.8},
    "school": {"poi:school": 0.6, "poi:college": 0.5, "poi:university": 0.3, "bus_stop": 0.2},
    "religious": {"poi:place_of_worship": 0.6, "bus_stop": 0.2},
    "hospital": {"poi:hospital": 0.6, "poi:clinic": 0.4, "bus_stop": 0.2},
    "police": {"poi:police": 0.6, "bus_stop": 0.2},
    "post_office": {"poi:post_office": 0.6, "bus_stop": 0.2},
    "military": {"poi:military": 0.6, "bus_stop": 0.2},
    "junction": {"junction": 0.5, "bus_stop": 0.4, "place:village": 0.15, "place:hamlet": 0.15, "place:locality": 0.2,
                 "place:suburb": 0.15, "place:neighbourhood": 0.15, "place:town": 0.1},
    "town": {"place:town": 0.6, "place:city": 0.6, "place:suburb": 0.3, "place:village": 0.3, "bus_station": 0.3},
    "bridge": {"bridge": 0.6, "bus_stop": 0.3},
    "locality": {"bus_stop": 0.45, "bus_station": 0.3, "place:village": 0.3, "place:hamlet": 0.3, "place:town": 0.35,
                 "place:city": 0.35, "place:suburb": 0.3, "place:locality": 0.3, "place:neighbourhood": 0.25,
                 "junction": 0.3, "place:isolated_dwelling": 0.1},
}
DEFAULT_COMPAT = {"bus_stop": 0.4, "place:village": 0.2, "place:hamlet": 0.2, "place:locality": 0.2, "junction": 0.2}
KM_PER_STAGE = 1.55          # typical straight-line km per fare stage
MAX_SKIP = 20
MAX_CANDS = 10


def build_index(feats):
    si_keys = collections.defaultdict(set)
    lat_keys = collections.defaultdict(set)
    for i, f in enumerate(feats):
        for k, v in f["names"].items():
            if not v:
                continue
            for part in re.split(r"[;/]", v):
                part = part.strip()
                if not part:
                    continue
                if SI_RX.search(part):
                    core = parse_stop(normalise_si(part))[0]
                    for s in {part, core}:
                        ks = key_si(s)
                        if len(ks) >= 2:
                            si_keys[ks].add(i)
                elif k in ("name", "name:en", "alt_name", "old_name", "official_name", "int_name"):
                    for s in {part, core_en(part)}:
                        kl = key_lat(s)
                        if len(kl) >= 3:
                            lat_keys[kl].add(i)
    return si_keys, lat_keys


routes = json.load(open(os.path.join(WORK, "routes_merged.json")))
feats = json.load(open(os.path.join(WORK, "osm_features.json")))
si_keys, lat_keys = build_index(feats)
si_list, lat_list = list(si_keys), list(lat_keys)


name_cache = {}


def candidates(core_si):
    if core_si in name_cache:
        return name_cache[core_si]
    out = {}
    ks = key_si(core_si)
    if len(ks) >= 2:
        for k, sc, _ in process.extract(ks, si_list, scorer=fuzz.ratio, score_cutoff=86, limit=12):
            for i in si_keys[k]:
                out[i] = max(out.get(i, 0), sc / 100)
    kl = key_lat(romanise(core_si))
    if len(kl) >= 4:
        for k, sc, _ in process.extract(kl, lat_list, scorer=fuzz.ratio, score_cutoff=86, limit=12):
            for i in lat_keys[k]:
                out[i] = max(out.get(i, 0), sc / 100 - 0.03)   # romanisation is a bit less certain
    name_cache[core_si] = out
    return out


def process_route(ri):
    occ = []
    stats = collections.Counter()
    for r in [routes[ri]]:
        rows = r["rows"]
        stages = []
        for x in rows:
            src = decode(x["name_enc"])
            nm = normalise_si(src)
            core, typ, en_suf = parse_stop(nm)
            cands = []
            if typ != "km_post" and core:
                for fi, sim in candidates(core).items():
                    f = feats[fi]
                    compat = TYPE_COMPAT.get(typ, DEFAULT_COMPAT).get(f["cat"], 0.0)
                    if compat == 0 and not f["cat"].startswith("place"):
                        compat = -0.15        # an unrelated POI (shop etc.) with the same name
                    cands.append((fi, sim, compat))
            # keep the best few per stage (by emission) but keep geographic diversity
            cands.sort(key=lambda c: -(2 * c[1] + c[2]))
            stages.append({"stage": x["stage"], "fare": x["fare"], "name_si_source": src, "name_si": nm,
                           "core_si": core, "stop_type": typ, "en_suffix": en_suf, "cands": cands[:MAX_CANDS]})

        # ---------- Viterbi with skips
        n = len(stages)
        # state: (stage index, cand index); best[(i,j)] = (score, prev_state)
        best = {}
        flat = []  # list of (i, j, lat, lon, emis)
        for i, s in enumerate(stages):
            for j, (fi, sim, compat) in enumerate(s["cands"]):
                f = feats[fi]
                flat.append((i, j, f["lat"], f["lon"], 2.2 * sim + compat - 1.6))
        by_stage = collections.defaultdict(list)
        for t in flat:
            by_stage[t[0]].append(t)
        SKIP_PEN = 0.02
        start = ("S",)
        best[start] = (0.0, None)
        states_by_stage = {-1: [(start, None)]}
        far_best = []   # top states from stages outside the skip window (for bridging long gaps)
        for i in range(n):
            states_by_stage[i] = []
            # refresh far_best with the stage that just left the window
            leaving = i - MAX_SKIP - 2
            if leaving >= 0:
                far_best.extend(states_by_stage[leaving])
                far_best.sort(key=lambda t: -best[t[0]][0])
                del far_best[8:]
            for (_, j, lat, lon, emis) in by_stage[i]:
                bsc, bprev = None, None
                preds = [(pi, st) for pi in range(max(0, i - MAX_SKIP - 1), i) for st in states_by_stage[pi]]
                preds += [(-1, (start, None))]
                preds += [(st[0][0], st) for st in far_best]
                for pi, (pst, ppt) in preds:
                    psc = best[pst][0]
                    gap = i - pi
                    skipped = gap - 1 if pi >= 0 else i
                    if ppt is None:
                        trans = 0.0
                    else:
                        d = hav(ppt, (lat, lon)) / 1000
                        exp = KM_PER_STAGE * gap
                        if d > 3.2 * gap + 3.0 or d < 0.03:
                            continue
                        trans = -0.55 * abs(math.log((d + 0.6) / (exp + 0.6)))
                    sc = psc + emis + trans - SKIP_PEN * skipped
                    if bsc is None or sc > bsc:
                        bsc, bprev = sc, pst
                if bsc is not None:
                    st = (i, j)
                    best[st] = (bsc, bprev)
                    states_by_stage[i].append((st, (lat, lon)))
        # pick the best final state anywhere (trailing skips penalised)
        final, fsc = start, -1e9
        for i in range(n):
            for (st, _) in states_by_stage[i]:
                sc = best[st][0] - SKIP_PEN * (n - 1 - i)
                if sc > fsc:
                    fsc, final = sc, st
        chosen = {}
        st = final
        while st and st != start:
            chosen[st[0]] = st[1]
            st = best[st][1]
        for i, s in enumerate(stages):
            rec = {"route": r["code"], "route_idx": ri, **{k: v for k, v in s.items() if k != "cands"},
                   "n_cands": len(s["cands"])}
            if i in chosen:
                fi, sim, compat = s["cands"][chosen[i]]
                f = feats[fi]
                rec["osm"] = {"fi": fi, "type": f["k"], "id": f["id"], "cat": f["cat"], "lat": f["lat"], "lon": f["lon"],
                              "name": f["names"].get("name:si") or f["names"].get("name"),
                              "name_en": f["names"].get("name:en") or (f["names"].get("name") if not SI_RX.search(f["names"].get("name", "")) else None),
                              "name_ta": f["names"].get("name:ta"), "sim": round(sim, 3), "compat": compat}
                stats["matched"] += 1
            else:
                stats["unmatched"] += 1
            occ.append(rec)
    return occ, stats


def main():
    import concurrent.futures as cf
    print("osm keys", len(si_list), len(lat_list), file=sys.stderr)
    occ, stats = [], collections.Counter()
    with cf.ProcessPoolExecutor(max_workers=14) as ex:
        for k, (recs, st) in enumerate(ex.map(process_route, range(len(routes)), chunksize=4)):
            occ.extend(recs); stats.update(st)
            if k % 100 == 0:
                print(k, dict(stats), file=sys.stderr)
    json.dump(occ, open(os.path.join(WORK, "occ.json"), "w"), ensure_ascii=False)
    print("done", dict(stats), "rate", round(stats["matched"] / (stats["matched"] + stats["unmatched"]), 3))


if __name__ == "__main__":
    main()
