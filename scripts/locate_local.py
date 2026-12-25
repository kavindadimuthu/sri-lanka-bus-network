#!/usr/bin/env python3
"""Stage 3b: relaxed *local* OSM matching for stops still unlocated after OSM + Google.

Because the expected position of an unlocated stage is now tight (between located neighbours), we can
accept looser name matches (spelling variants) if the OSM feature is near that position AND on the
route's road. Output: work/occ_local.json {"route|stage": anchor}
"""
import json, os, sys, collections, math, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav, Line
from sinhala_text import parse_stop, romanise, key_si, key_lat, core_en, normalise_si
from rapidfuzz import fuzz

SI_RX = re.compile(r"[඀-෿]")
CELL = 0.02


def main():
    occ = json.load(open(os.path.join(WORK, "occ_geo.json")))
    feats = json.load(open(os.path.join(WORK, "osm_features.json")))
    paths = {k: Line([tuple(p) for p in v]) for k, v in json.load(open(os.path.join(WORK, "route_paths.json"))).items()}
    grid = collections.defaultdict(list)
    for i, f in enumerate(feats):
        if not f["names"]:
            continue
        grid[(int(f["lat"] / CELL), int(f["lon"] / CELL))].append(i)
    fkeys = {}

    def keys(i):
        if i in fkeys:
            return fkeys[i]
        si, la = set(), set()
        for k, v in feats[i]["names"].items():
            for part in re.split(r"[;/]", v or ""):
                part = part.strip()
                if not part:
                    continue
                if SI_RX.search(part):
                    si.add(key_si(parse_stop(normalise_si(part))[0]))
                elif k in ("name", "name:en", "alt_name", "old_name", "official_name"):
                    la.add(key_lat(core_en(part)))
        fkeys[i] = (si, la)
        return fkeys[i]

    out = {}
    n_try = 0
    for o in occ:
        if o["geo"] not in ("interpolated",) or o["stop_type"] == "km_post" or "pos" not in o:
            continue
        L = paths.get(o["route"])
        if L is None:
            continue
        n_try += 1
        rad = min(4.0, o.get("uncert_km", 1.0) * 1.3 + 0.8)
        lat, lon = o["pos"]
        ks = key_si(o["core_si"])
        kl = key_lat(romanise(o["core_si"]))
        best = None
        r_cells = int(rad / 111 / CELL) + 1
        ci, cj = int(lat / CELL), int(lon / CELL)
        for di in range(-r_cells, r_cells + 1):
            for dj in range(-r_cells, r_cells + 1):
                for i in grid.get((ci + di, cj + dj), []):
                    f = feats[i]
                    d = hav((lat, lon), (f["lat"], f["lon"])) / 1000
                    if d > rad:
                        continue
                    si, la = keys(i)
                    sim = 0
                    for k in si:
                        if k and ks:
                            s = fuzz.ratio(ks, k)
                            if min(len(ks), len(k)) >= 4:
                                s = max(s, fuzz.partial_ratio(ks, k) - 6)
                            sim = max(sim, s)
                    for k in la:
                        if k and len(kl) >= 3:
                            s = fuzz.ratio(kl, k) - 3
                            if min(len(kl), len(k)) >= 5:
                                s = max(s, fuzz.partial_ratio(kl, k) - 10)
                            sim = max(sim, s)
                    if sim < 75:
                        continue
                    pr = L.project((f["lat"], f["lon"]), lo=max(0, o["ch"] - (rad + 1) * 1000), hi=o["ch"] + (rad + 1) * 1000)
                    if not pr or pr[1] > (500 if f["cat"].startswith("place") else 300):
                        continue
                    score = sim / 100 * 2 - d / rad * 0.4 - pr[1] / 1000 + (0.2 if f["cat"] in ("bus_stop", "bus_station") else 0)
                    if best is None or score > best[0]:
                        best = (score, i, sim, pr)
        if best:
            _, i, sim, pr = best
            f = feats[i]
            out[f'{o["route"]}|{o["stage"]}'] = {"src": "osm", "fi": i, "type": f["k"], "id": f["id"], "cat": f["cat"],
                                                 "lat": f["lat"], "lon": f["lon"], "name": f["names"].get("name:si") or f["names"].get("name"),
                                                 "sim": round(sim / 100, 3), "compat": 0.0, "local": True}
    json.dump(out, open(os.path.join(WORK, "occ_local.json"), "w"), ensure_ascii=False)
    print("tried", n_try, "matched", len(out))


if __name__ == "__main__":
    main()
