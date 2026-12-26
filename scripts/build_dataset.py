#!/usr/bin/env python3
"""Stage 4: assemble the published dataset from located route-stage occurrences.

 1. confidence + method per occurrence
 2. cross-route adoption (an unlocated stage takes the location of the same-named stop found on
    another route, if that point lies on this route's road)
 3. consolidation into physical stops (one stop per place)
 4. names (Sinhala normalised, English common spelling, Tamil where known)
 5. admin areas (province, district, DS division, GN division), elevation
 6. final road shapes per route (local OSRM through all stops), distances, QA flags
 7. write dataset/ (CSV, GeoJSON, GeoPackage, GTFS-compatible subset)
"""
import json, os, sys, re, math, collections, datetime, csv
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, WORK, hav, Line, osrm_route, google, BudgetExceeded
from sinhala_text import parse_stop, romanise, key_si, key_lat, core_en, normalise_si
from stop_ids import Registry, release_label
import provenance
import copy
import review_lib as RL
import fare_tables as FT

TODAY = datetime.date.today().isoformat()
FARE_DATE = "2026-07-06"
OUT = os.path.join(ROOT, "dataset")
os.makedirs(OUT, exist_ok=True)
SI_RX = re.compile(r"[඀-෿]")
NO_VIA = {"ඔබට අවශ්‍ය බස් ගාස්තුව දැනගැනීමට", ""}


# ------------------------------------------------------------------ helpers
def method_of(o):
    if o["geo"] == "anchor":
        a = o["anchor"]
        if a.get("via") == "bus_stop_pin":
            return "google_bus_stop"
        if a["src"] == "google_places":
            return "google_place"
        if a["src"] == "google_geocode":
            return "google_geocode"
        c = a.get("cat", "")
        if c == "bus_stop":
            return "osm_bus_stop"
        if c == "bus_station":
            return "osm_bus_station"
        if c.startswith("place:"):
            return "osm_place"
        if c in ("junction", "bridge", "railway_station"):
            return "osm_feature"
        return "osm_poi"
    return {"interpolated": "route_interpolated", "extrapolated": "route_extrapolated"}.get(o["geo"], "unlocated")


# a found stop is "far from its neighbours" when the straight-line distance to the found stops before and after it
# (only one side for a first/last stop) is more than NEIGHBOUR_RATIO x and NEIGHBOUR_EXCESS_KM km beyond what the
# fare stages imply (route median km per stage)
NEIGHBOUR_RATIO, NEIGHBOUR_EXCESS_KM = 1.3, 8.0
BASE_CONF = {"google_bus_stop": 0.9, "google_place": 0.88, "google_geocode": 0.78, "osm_bus_stop": 0.9, "osm_bus_station": 0.92,
             "osm_feature": 0.82, "osm_poi": 0.84, "osm_place": 0.7, "manual_review": 1.0}


def pos_close(o, rep, km=3.0):
    """the OSM match of an appearance is near the stop's position (same place, not a namesake)"""
    p = rep.get("pos")
    return bool(p) and hav(p, (o["osm"]["lat"], o["osm"]["lon"])) <= km * 1000


def confidence(o, m):
    if m in BASE_CONF:
        a = o["anchor"]
        c = BASE_CONF[m]
        sim = a.get("sim", 0.9)
        if sim < 0.9:
            c -= 0.08
        if sim < 0.85:
            c -= 0.05
        if o.get("resid_km", 0) > 1.2:
            c -= 0.2
        elif o.get("resid_km", 0) > 0.7:
            c -= 0.08
        if (o.get("snap_m") or 0) > 300 and m not in ("google_place", "google_bus_stop"):
            c -= 0.08
        if m == "osm_poi" and a.get("compat", 0) <= 0:
            c -= 0.12
        POI = {"school", "primary_school", "secondary_school", "university", "place_of_worship", "hindu_temple", "church",
               "mosque", "buddhist_temple", "hospital", "police", "post_office", "lodging", "restaurant", "store", "doctor"}
        if m == "google_place" and o["stop_type"] in ("locality", "town", "junction", "bus_stand") and set(a.get("types", [])) & POI:
            c -= 0.2
            o["poi_proxy"] = True
        return round(max(0.3, min(0.98, c)), 2)
    if m == "route_interpolated":
        gap = 1
        if o.get("bracket"):
            gap = min(o["stage"] - o["bracket"][0], o["bracket"][1] - o["stage"])
        return round(max(0.15, 0.45 - 0.06 * (gap - 1)), 2)
    if m == "route_extrapolated":
        return 0.12
    return 0.0


def conf_class(c):
    return "high" if c >= 0.8 else "medium" if c >= 0.55 else "low"


def title_case(s):
    return " ".join(w[:1].upper() + w[1:] if w and w[0].isalpha() else w for w in s.split())


EN_SUFFIX = {"university": "University", "factory": "Factory", "bus_stand": "Bus Stand", "depot": "Depot", "railway_station": "Railway Station", "junction": "Junction",
             "school": "School", "religious": "Temple", "hospital": "Hospital", "police": "Police",
             "post_office": "Post Office", "military": "Army Camp", "bridge": "Bridge", "culvert": "Culvert",
             "bend": "Bend", "town": "Town", "road": "Road", "market": "Market", "office": "Office"}


EXONYM = {"කොළඹ": "Colombo", "මහනුවර": "Kandy", "නුවර": "Kandy", "ගාල්ල": "Galle", "මාතර": "Matara", "යාපනය": "Jaffna",
          "මීගමුව": "Negombo", "ත්‍රිකුණාමලය": "Trincomalee", "ත්‍රිකූණාමලය": "Trincomalee", "මඩකලපුව": "Batticaloa",
          "කෑගල්ල": "Kegalle", "කුරුණෑගල": "Kurunegala", "නුවරඑළිය": "Nuwara Eliya", "නුවරඑලිය": "Nuwara Eliya",
          "අනුරාධපුරය": "Anuradhapura", "අනුරාධපුර": "Anuradhapura", "පොළොන්නරුව": "Polonnaruwa", "බදුල්ල": "Badulla",
          "රත්නපුර": "Ratnapura", "හම්බන්තොට": "Hambantota", "මොණරාගල": "Monaragala", "අම්පාර": "Ampara",
          "වව්නියාව": "Vavuniya", "වවුනියාව": "Vavuniya", "මන්නාරම": "Mannar", "මුලතිව්": "Mullaitivu", "කිලිනොච්චි": "Kilinochchi",
          "පුත්තලම": "Puttalam", "හලාවත": "Chilaw", "කළුතර": "Kalutara", "පානදුර": "Panadura", "මොරටුව": "Moratuwa",
          "දඹුල්ල": "Dambulla", "මාතලේ": "Matale", "ගම්පහ": "Gampaha", "අවිස්සාවේල්ල": "Avissawella",
          "කන්කසන්තුරෙයි": "Kankesanthurai", "පේදුරුතුඩුව": "Point Pedro", "අක්කරෙයිපත්තු": "Akkaraipattu",
          "කල්මුණේ": "Kalmunai", "කල්මුණෙයි": "Kalmunai", "පොතුවිල්": "Pottuvil", "කතරගම": "Kataragama", "තිස්සමහාරාමය": "Tissamaharama",
          "බණ්ඩාරවෙල": "Bandarawela", "හැටන්": "Hatton", "ඇඹිලිපිටිය": "Embilipitiya", "වැල්ලවාය": "Wellawaya",
          "මහියංගනය": "Mahiyanganaya", "හබරණ": "Habarana", "කැකිරාව": "Kekirawa", "කොටුව": "Fort", "පිටකොටුව": "Pettah",
          "මහරගම": "Maharagama", "නුගේගොඩ": "Nugegoda", "අලුත්ගම": "Aluthgama", "බෙන්තොට": "Bentota", "අම්බලන්ගොඩ": "Ambalangoda",
          "හික්කඩුව": "Hikkaduwa", "වැලිගම": "Weligama", "තංගල්ල": "Tangalle", "දෙනියාය": "Deniyaya", "අකුරැස්ස": "Akuressa",
          "බලංගොඩ": "Balangoda", "හපුතලේ": "Haputale", "ඇල්ල": "Ella", "පස්සර": "Passara", "බිබිල": "Bibile", "අම්බේවෙල": "Ambewela",
          "ගම්පොළ": "Gampola", "නාවලපිටිය": "Nawalapitiya", "කඩුගන්නාව": "Kadugannawa", "මාවනැල්ල": "Mawanella", "වරකාපොල": "Warakapola",
          "නිට්ටඹුව": "Nittambuwa", "කඩවත": "Kadawatha", "කිරිබත්ගොඩ": "Kiribathgoda", "පේලියගොඩ": "Peliyagoda", "වත්තල": "Wattala",
          "ජාඇල": "Ja-Ela", "කටුනායක": "Katunayake", "මාරවිල": "Marawila", "වෙන්නප්පුව": "Wennappuwa", "කල්පිටිය": "Kalpitiya",
          "ආනමඩුව": "Anamaduwa", "නිකවැරටිය": "Nikaweratiya", "මහව": "Maho", "ගල්ගමුව": "Galgamuwa", "තඹුත්තේගම": "Thambuttegama",
          "මැදවච්චිය": "Medawachchiya", "හොරොව්පොතාන": "Horowpothana", "කන්තලේ": "Kantale", "සේරුවිල": "Seruwila", "මූතූර්": "Muttur",
          "වාලච්චේන": "Valachchenai", "ඒරාවූර්": "Eravur", "කාත්තන්කුඩි": "Kattankudy", "සම්මාන්තුරෙයි": "Sammanthurai",
          "මහඔය": "Mahaoya", "දෙහිඅත්තකණ්ඩිය": "Dehiattakandiya", "හිඟුරක්ගොඩ": "Hingurakgoda", "මින්නේරිය": "Minneriya",
          "ගිරිතලේ": "Giritale", "මනම්පිටිය": "Manampitiya", "වැලිකන්ද": "Welikanda", "දිඹුලාගල": "Dimbulagala", "හොරණ": "Horana",
          "මතුගම": "Matugama", "අගලවත්ත": "Agalawatta", "බුලත්සිංහල": "Bulathsinhala", "ඉංගිරිය": "Ingiriya", "පාදුක්ක": "Padukka",
          "හෝමාගම": "Homagama", "කොට්ටාව": "Kottawa", "කඩුවෙල": "Kaduwela", "මාලබේ": "Malabe", "බත්තරමුල්ල": "Battaramulla",
          "දෙහිවල": "Dehiwala", "ගල්කිස්ස": "Mount Lavinia", "වැල්ලවත්ත": "Wellawatte", "බොරැල්ල": "Borella", "මරදාන": "Maradana",
          "කිරුළපන": "Kirulapone", "පිළියන්දල": "Piliyandala", "කැස්බෑව": "Kesbewa", "රත්මලාන": "Ratmalana", "පුත්තූර්": "Puttur",
          "පරන්තන්": "Paranthan", "එළුවන්කුලම": "Eluvankulam", "මරදන්කඩවල": "Maradankadawala", "ඉඟිනියාගල": "Inginiyagala",
          "සියඹලාණ්ඩුව": "Siyambalanduwa", "බුත්තල": "Buttala", "තණමල්විල": "Thanamalwila", "උඩවලව": "Udawalawe", "සූරියවැව": "Suriyawewa",
          "වීරකැටිය": "Weeraketiya", "බෙලිඅත්ත": "Beliatta", "කැබිතිගොල්ලෑව": "Kebithigollewa", "පදවිය": "Padaviya"}
SI2EN = {}


def build_si2en(feats):
    cnt = collections.defaultdict(collections.Counter)
    for f in feats:
        nm = f["names"]
        si = nm.get("name:si") or (nm.get("name") if nm.get("name") and SI_RX.search(nm["name"]) else None)
        en = nm.get("name:en") or (nm.get("name") if nm.get("name") and not SI_RX.search(nm["name"]) else None)
        if not si or not en:
            continue
        csi = parse_stop(normalise_si(si.split(";")[0]))[0]
        cen = core_en(en.split(";")[0])
        if csi and cen and fuzz_ok(csi, cen) or (csi in EXONYM):
            w = 3 if f["cat"].startswith("place") else 1
            cnt[key_si(csi)][title_case(cen)] += w
    for k, c in cnt.items():
        SI2EN[k] = c.most_common(1)[0][0]
    for k, v in EXONYM.items():
        SI2EN[key_si(k)] = v


def english_name(name_si, core_si, stop_type, src_latin):
    return english_name_src(name_si, core_si, stop_type, src_latin)[0]


def english_name_src(name_si, core_si, stop_type, src_latin):
    """common-spelling English name: map name (OSM/Google) core + type suffix; else romanised.
    Returns (name, source) - source says where the base name came from (published in dataset/provenance/)."""
    bracket = ""
    m = re.search(r"\((.*?)\)", name_si)
    if m:
        bracket = " (" + romanise(m.group(1)) + ")"
    if stop_type == "km_post":
        num = re.findall(r"\d+(?:/\d+)?", name_si)
        return ((f"{num[0]} km Post" if "කි.මී" in name_si else f"{num[0]} Post") if num else romanise(name_si)), "km_post_rule"
    base, src = EXONYM.get(core_si), "town_name_table"
    if not base and src_latin:
        c = core_en(src_latin)
        if c and fuzz_ok(core_si, c):
            base, src = title_case(c), "matched_place_name"
    if key_si(core_si) in {key_si(k) for k in EXONYM} and not base:
        base, src = EXONYM.get(core_si) or SI2EN.get(key_si(core_si)), "town_name_table"
    if not base and key_si(core_si) in SI2EN:
        base, src = SI2EN[key_si(core_si)], "osm_name_pairs"
    if not base:
        # multi-word core: translate word by word where known (e.g. "<town> <place>")
        parts = core_si.split()
        if len(parts) > 1 and any(key_si(p) in SI2EN for p in parts):
            base, src = " ".join(SI2EN.get(key_si(p), romanise(p)) for p in parts), "osm_name_pairs_word_by_word"
    if not base:
        base, src = romanise(core_si), "transliterated"
    suf = EN_SUFFIX.get(stop_type)
    if suf and suf.lower() not in base.lower():
        base = f"{base} {suf}"
    if "/" in name_si and "(" not in name_si:
        alt = name_si.split("/", 1)[1]
        base += " / " + romanise(alt)
    return (base + bracket).strip(), src


def fuzz_ok(core_si, latin):
    from rapidfuzz import fuzz
    a, b = key_lat(romanise(core_si)), key_lat(latin)
    if not (a and b):
        return False
    if fuzz.ratio(a, b) >= 78:
        return True
    return fuzz.partial_ratio(a, b) >= 90 and min(len(a), len(b)) / max(len(a), len(b)) >= 0.8


# ------------------------------------------------------------------ main
def main():
    routes = {r["code"]: r for r in json.load(open(os.path.join(WORK, "routes_merged.json")))}
    occ = json.load(open(os.path.join(WORK, "occ_geo.json")))
    feats = json.load(open(os.path.join(WORK, "osm_features.json")))
    paths = {k: Line([tuple(p) for p in v]) for k, v in json.load(open(os.path.join(WORK, "route_paths.json"))).items()}
    build_si2en(feats)
    print("si2en", len(SI2EN), file=sys.stderr)

    # 0. fares: NTC's national fare tables are the source; every fare printed in the route PDF is checked
    #    against the normal table and a mismatch (a misprint in the route PDF) takes the table's value
    fare_path = FT.table_path(FARE_DATE)
    fare_tab = FT.load(fare_path)
    probs = FT.check(fare_tab)
    if probs:
        raise SystemExit(f"fare table {fare_path} fails its checks (run scripts/fare_tables.py):\n  " + "\n  ".join(probs[:20]))
    fare_mismatch = {}
    for code, r in routes.items():
        for x in r["rows"]:
            t = fare_tab.get(x["stage"])
            if t is None:
                raise SystemExit(f"route {code} stage {x['stage']} is beyond the fare table (max {max(fare_tab)})")
            if x["fare"] != t["normal"]:
                fare_mismatch[(code, x["stage"])] = {"route_id": code, "stage": x["stage"], "printed": x["fare"],
                                                     "table": t["normal"], "pages": r["pages"]}
                x["fare"] = t["normal"]
    for o in occ:
        o["fare"] = fare_tab[o["stage"]]["normal"]
    print(f"fares: table {os.path.basename(fare_path)}, route PDF misprints corrected: {len(fare_mismatch)}", file=sys.stderr)

    # 1. method / confidence (stop type re-parsed from the name with the current rules)
    for o in occ:
        o["core_si"], o["stop_type"], o["en_suffix"] = parse_stop(o["name_si"])
        o["method"] = method_of(o)
        o["conf"] = confidence(o, o["method"])

    # 2. cross-route adoption
    located_by_name = collections.defaultdict(list)
    for o in occ:
        if o["method"] in BASE_CONF and "pos" in o:
            located_by_name[o["name_si"]].append(o)
    adopted = 0
    for o in occ:
        if o["method"] not in ("route_interpolated", "route_extrapolated") or "pos" not in o:
            continue
        L = paths.get(o["route"])
        best = None
        for c in located_by_name.get(o["name_si"], []):
            if c["route"] == o["route"]:
                continue
            d = hav(o["pos"], c["pos"]) / 1000
            if d > max(1.5, o.get("uncert_km", 1) + 1.0):
                continue
            if L is not None and o.get("ch") is not None:
                pr = L.project(tuple(c["pos"]), lo=max(0, o["ch"] - 6000), hi=o["ch"] + 6000)
                if not pr or pr[1] > 400:
                    continue
                pos = pr[2]
            else:
                pos = tuple(c["pos"])
            if best is None or c["conf"] > best[0]["conf"]:
                best = (c, pos)
        if best:
            c, pos = best
            o["adopted_from"] = f'{c["route"]}|{c["stage"]}'
            o["adopted_dist_m"] = round(hav(o["pos"], c["pos"]))
            o["anchor"] = c["anchor"]
            o["method"] = c["method"]
            o["conf"] = round(c["conf"] - 0.05, 2)
            o["pos"] = pos
            o["geo"] = "adopted"
            adopted += 1
    print("adopted", adopted, file=sys.stderr)

    # 2b. re-estimate unlocated stages between their (possibly new) located neighbours, along the road
    by_r = collections.defaultdict(list)
    for o in occ:
        by_r[o["route"]].append(o)
    seg_cache = {}
    reint = 0
    for code, lst in by_r.items():
        lst.sort(key=lambda o: o["stage"])
        loc = [o for o in lst if o["method"] in BASE_CONF and "pos" in o]
        for o in lst:
            if o["method"] not in ("route_interpolated", "route_extrapolated"):
                continue
            prev = max((c for c in loc if c["stage"] < o["stage"]), key=lambda c: c["stage"], default=None)
            nxt = min((c for c in loc if c["stage"] > o["stage"]), key=lambda c: c["stage"], default=None)
            if not (prev and nxt):
                continue
            if o["method"] == "route_interpolated" and o.get("bracket") == [prev["stage"], nxt["stage"]]:
                continue
            key = (tuple(prev["pos"]), tuple(nxt["pos"]))
            if key not in seg_cache:
                r_ = osrm_route([key[0], key[1]], overview="full")
                seg_cache[key] = Line(r_["geom"]) if r_ else None
            L = seg_cache[key]
            if L is None:
                continue
            t = (o["stage"] - prev["stage"]) / (nxt["stage"] - prev["stage"])
            o["pos"] = L.at(t * L.length)
            o["bracket"] = [prev["stage"], nxt["stage"]]
            o["reestimated"] = True
            o["method"] = "route_interpolated"
            o["geo"] = "interpolated"
            o["conf"] = confidence(o, "route_interpolated")
            reint += 1
    print("re-interpolated", reint, file=sys.stderr)

    # 3. consolidation (union-find per name)
    parent = list(range(len(occ)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    byname = collections.defaultdict(list)
    merge_edges = []
    for i, o in enumerate(occ):
        if "pos" in o:
            byname[o["name_si"]].append(i)
    for nm, idx in byname.items():
        for a in range(len(idx)):
            oa = occ[idx[a]]
            for b in range(a + 1, len(idx)):
                ob = occ[idx[b]]
                d = hav(oa["pos"], ob["pos"])
                la, lb = oa["method"] in BASE_CONF, ob["method"] in BASE_CONF
                same_src = la and lb and oa["anchor"].get("id", oa["anchor"].get("place_id")) == ob["anchor"].get("id", ob["anchor"].get("place_id"))
                thr = 500 if (la and lb) else 2500 if (not la and not lb) else 600
                if d <= thr or (same_src and d <= 1500):
                    rule = ("same_source_within_1500m" if d > thr else
                            "both_located_within_500m" if (la and lb) else "both_estimated_within_2500m" if (not la and not lb)
                            else "located_and_estimated_within_600m")
                    ra, rb = find(idx[a]), find(idx[b])
                    if ra != rb:  # log only links that join two separate groups (a spanning tree per stop)
                        merge_edges.append((idx[a], idx[b], round(d), rule))
                    parent[ra] = rb
    clusters = collections.defaultdict(list)
    for i, o in enumerate(occ):
        if "pos" in o:
            clusters[find(i)].append(i)
        else:
            clusters[("nopos", i)].append(i)

    # 4. stops
    stops = []
    occ_stop = {}
    for key, idx in clusters.items():
        mem = [occ[i] for i in idx]
        rep_idx = max(idx, key=lambda i: (occ[i]["conf"], occ[i]["method"] in BASE_CONF))
        rep = occ[rep_idx]
        s = {"members": idx, "rep": rep, "rep_idx": rep_idx}
        stops.append(s)
    release = release_label()

    def stop_sort(s):
        return (s["rep"]["name_si"], round(s["rep"].get("pos", (0, 0))[0], 3), round(s["rep"].get("pos", (0, 0))[1], 3))

    # 3b. accepted manual-review fixes (review/reviews.csv + review/resolutions.csv, see review_lib.py)
    fixes = RL.accepted_fixes()
    fix_log = []
    if fixes:
        stops.sort(key=stop_sort)
        dry_ids, _ = copy.deepcopy(Registry.load()).assign([(s["rep"]["name_si"], s["rep"].get("pos")) for s in stops], release)
        by_sid = {sid: s for s, sid in zip(stops, dry_ids)}
        key_idx = {f'{o["route"]}|{o["stage"]}': i for i, o in enumerate(occ)}

        def stop_of(i):
            return next((s for s in stops if i in s["members"]), None)

        def detach(i):
            s = stop_of(i)
            if s is not None:
                s["members"] = [m for m in s["members"] if m != i]
                if not s["members"]:
                    stops.remove(s)
                s["changed"] = True

        for fx in fixes:
            rid, tt, tid = fx["review_id"], fx["target_type"], fx["target_id"]
            pos = (float(fx["sug_lat"]), float(fx["sug_lon"])) if fx.get("sug_lat") and fx.get("sug_lon") else None
            same = by_sid.get(fx.get("sug_same_as")) if fx.get("sug_same_as") else None
            if fx.get("sug_same_as") and same is None:
                fix_log.append({"review_id": rid, "applied": False, "what": f"stop {fx['sug_same_as']} not found"})
                continue
            if tt == "route_stop":
                i = key_idx.get(tid)
                if i is None:
                    fix_log.append({"review_id": rid, "applied": False, "what": "route stop not found"}); continue
                if same is not None:
                    detach(i)
                    merge_edges.append((i, same["rep_idx"], round(hav(occ[i]["pos"], occ[same["rep_idx"]]["pos"])) if "pos" in occ[i] else 0,
                                        f"manual_review_{rid}"))
                    same["members"].append(i); same["changed"] = True
                    occ[i]["manual_review"] = rid
                    fix_log.append({"review_id": rid, "applied": True, "what": f"{tid} assigned to stop {fx['sug_same_as']}"})
                if pos is not None:
                    if same is None:
                        detach(i)
                        occ[i]["pos"], occ[i]["manual_review"] = pos, rid
                        occ[i]["method"], occ[i]["conf"] = "manual_review", 1.0
                        stops.append({"members": [i], "rep": occ[i], "rep_idx": i, "manual_pos": pos, "manual": [rid]})
                        fix_log.append({"review_id": rid, "applied": True, "what": f"{tid} moved to its own position"})
                    else:
                        same["manual_pos"] = pos; same.setdefault("manual", []).append(rid)
                continue
            s = by_sid.get(tid)
            if s is None or s not in stops:
                fix_log.append({"review_id": rid, "applied": False, "what": f"stop {tid} not found (merged or retired)"}); continue
            s.setdefault("manual", []).append(rid)
            if same is not None and same is not s:
                merge_edges.append((s["rep_idx"], same["rep_idx"], round(hav(s["rep"]["pos"], same["rep"]["pos"])) if "pos" in s["rep"] else 0,
                                    f"manual_review_{rid}"))
                same["members"] += s["members"]; same["changed"] = True
                same.setdefault("manual", []).append(rid)
                stops.remove(s)
                fix_log.append({"review_id": rid, "applied": True, "what": f"stop {tid} merged into {fx['sug_same_as']}"})
                s = same
            if pos is not None:
                s["manual_pos"] = pos
                fix_log.append({"review_id": rid, "applied": True, "what": f"stop {tid} moved"})
            attrs = {k: fx["sug_" + k] for k in ("name_si", "name_en", "name_ta", "stop_type") if fx.get("sug_" + k)}
            if attrs:
                s.setdefault("manual_attr", {}).update(attrs)
                fix_log.append({"review_id": rid, "applied": True, "what": f"stop {tid}: " + ", ".join(attrs)})
            if fx.get("sug_separate") and not attrs and pos is None and same is None:
                fix_log.append({"review_id": rid, "applied": False,
                                "what": "split needs the appearances to separate: resolve with route-stop fixes"})
        for s in stops:
            if s.pop("changed", False):
                s["rep_idx"] = max(s["members"], key=lambda i: (occ[i]["conf"], occ[i]["method"] in BASE_CONF))
                s["rep"] = occ[s["rep_idx"]]
        print(f"review fixes: {sum(f['applied'] for f in fix_log)} applied, {sum(not f['applied'] for f in fix_log)} not applied", file=sys.stderr)

    # permanent ids from registry/stop_ids.csv (see stop_ids.py); rows are written in id order
    stops.sort(key=stop_sort)
    id_reg = Registry.load()
    ids, id_report = id_reg.assign([(s["rep"]["name_si"], s["rep"].get("pos")) for s in stops], release)
    for s, sid in zip(stops, ids):
        s["sid"] = sid
    stops.sort(key=lambda s: s["sid"])
    print(f"stop ids ({release}): reused {id_report['reused']}, new {len(id_report['new'])}, "
          f"retired {len(id_report['retired'])}, renamed {len(id_report['renamed'])}", file=sys.stderr)
    feat_by_id = {(f["k"], f["id"]): f for f in feats}
    rows = []
    for s in stops:
        sid = s["sid"]
        rep = s["rep"]
        rep_idx = s["rep_idx"]
        mem = [occ[i] for i in s["members"]]
        for i in s["members"]:
            occ_stop[i] = sid
        a = rep.get("anchor") if rep["method"] in BASE_CONF else None
        src_latin, name_ta, src_id, src_name = None, None, None, None
        raw = None
        if a:
            if a["src"] == "osm":
                f = feat_by_id.get((a["type"], a["id"]))
                if f:
                    nm = f["names"]
                    src_latin = nm.get("name:en") or (nm.get("name") if nm.get("name") and not SI_RX.search(nm["name"]) else None)
                    name_ta = nm.get("name:ta")
                src_id = f'osm:{ {"n": "node", "a": "way_or_relation"}.get(a["type"], a["type"]) }/{a["id"]}'.replace(" ", "")
                src_name = a.get("name")
                raw = (a["lat"], a["lon"])
            else:
                src_latin = a["name"] if a.get("name") and not SI_RX.search(a["name"]) else None
                src_id = f'google:{a.get("place_id")}'
                src_name = a.get("name")
                raw = (a.get("raw_lat", a["lat"]), a.get("raw_lon", a["lon"]))
        if not name_ta:
            # position from Google, but OSM matched the same name: keep OSM's Tamil name
            for o in [rep] + mem:
                f = feat_by_id.get((o["osm"].get("type"), o["osm"].get("id"))) if o.get("osm") and o["osm"].get("sim", 0) >= 0.9 else None
                if f and f["names"].get("name:ta") and (not pos_close(o, rep)):
                    continue
                if f and f["names"].get("name:ta"):
                    name_ta = f["names"]["name:ta"]
                    break
        pos = rep.get("pos")
        spread = 0
        if pos:
            spread = max((hav(pos, o["pos"]) for o in mem if "pos" in o), default=0)
        name_si = rep["name_si"]
        variants = sorted({o["name_si_source"] for o in mem})
        core_si, typ = rep["core_si"], rep["stop_type"]
        checks = []
        if rep["method"] in BASE_CONF:
            checks.append("on_route_road" if (rep.get("snap_m") or 0) <= 300 or rep["method"] in ("google_place", "google_bus_stop") else "off_road_snapped")
            checks.append("route_order_ok")
            checks.append("stage_distance_ok" if rep.get("resid_km", 0) <= 1.2 else "stage_distance_outlier")
            if len({o["route"] for o in mem if o["method"] in BASE_CONF}) >= 2:
                checks.append("multi_route_agree")
            if rep.get("poi_proxy"):
                checks.append("located_via_named_poi")
        route_ids = sorted({o["route"] for o in mem})
        rows.append({
            "stop_id": sid, "name_si": name_si, "name_en": english_name(name_si, core_si, typ, src_latin),
            "_name_en_source": english_name_src(name_si, core_si, typ, src_latin)[1], "_rep": rep_idx,
            "name_ta": name_ta or "", "name_si_source_variants": " | ".join(variants), "stop_type": typ,
            "lat": round(pos[0], 6) if pos else None, "lon": round(pos[1], 6) if pos else None,
            "loc_method": rep["method"], "loc_source_id": src_id or "", "loc_source_name": src_name or "",
            "loc_name_match": round(a.get("sim", 0), 2) if a else None,
            "loc_confidence": rep["conf"], "loc_confidence_class": conf_class(rep["conf"]) if pos else "none",
            "raw_lat": round(raw[0], 6) if raw else None, "raw_lon": round(raw[1], 6) if raw else None,
            "loc_offset_road_m": (round(hav(raw, pos)) if raw and pos else None),
            "loc_n_occurrences": len(mem), "loc_spread_m": round(spread),
            "loc_checks": ";".join(checks), "loc_review": "auto", "loc_updated": TODAY,
            "n_routes": len(route_ids), "route_ids": ";".join(route_ids),
            "is_terminal": any(o["stage"] == 0 or o["stage"] == routes[o["route"]]["rows"][-1]["stage"] for o in mem),
        })
        row = rows[-1]
        row["_manual"] = s.get("manual", [])
        if s.get("manual_pos"):
            mp = s["manual_pos"]
            row.update(lat=round(mp[0], 6), lon=round(mp[1], 6), loc_method="manual_review", loc_confidence=1.0,
                       loc_confidence_class="high", loc_checks="manual_review", loc_source_id="review:" + s["manual"][-1],
                       loc_source_name="", loc_name_match=None, loc_offset_road_m=None,
                       raw_lat=round(mp[0], 6), raw_lon=round(mp[1], 6))
        for k, v in (s.get("manual_attr") or {}).items():
            row[k] = v
            if k == "name_en":
                row["_name_en_source"] = "manual_review"
    print("stops", len(rows), file=sys.stderr)

    # 5a. admin areas
    import shapely
    from shapely.geometry import shape, Point
    from shapely.strtree import STRtree
    ADM = {}
    for lvl, fld in (("ADM1", "province"), ("ADM2", "district"), ("ADM3", "ds_division"), ("ADM4", "gn_division")):
        g = json.load(open(os.path.join(ROOT, "admin", f"LKA_{lvl}.geojson")))
        geoms = [shape(f["geometry"]) for f in g["features"]]
        names = [f["properties"].get("shapeName") for f in g["features"]]
        ADM[fld] = (STRtree(geoms), geoms, names)
        del g
    def admin_of(lat, lon):
        out = {}
        p = Point(lon, lat)
        for fld, (tree, geoms, names) in ADM.items():
            hit = tree.query(p, predicate="intersects")
            if len(hit):
                out[fld] = names[hit[0]]
            else:
                nn = tree.nearest(p)
                out[fld] = names[nn] if nn is not None and geoms[nn].distance(p) < 0.02 else ""
        return out
    for r in rows:
        if r["lat"] is not None:
            r.update(admin_of(r["lat"], r["lon"]))
        else:
            r.update({"province": "", "district": "", "ds_division": "", "gn_division": ""})
    for fld in list(ADM):
        ADM[fld] = None

    # 5a2. Tamil names for Google-located stops (Place Details Pro, languageCode=ta; keep only Tamil script)
    TA_RX = re.compile(r"[\u0b80-\u0bff]")
    import concurrent.futures as cf
    def ta_name(pid):
        try:
            d = google("place_details_pro", f"https://places.googleapis.com/v1/places/{pid}?languageCode=ta", fieldmask="displayName")
        except BudgetExceeded:
            return None
        except Exception:
            return None
        t = d.get("displayName", {}).get("text", "")
        return t if TA_RX.search(t) else None
    todo = [r for r in rows if not r["name_ta"] and r["loc_source_id"].startswith("google:") and r["loc_source_id"] != "google:None"]
    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        for r, t in zip(todo, ex.map(lambda r: ta_name(r["loc_source_id"].split(":", 1)[1]), todo)):
            if t:
                r["name_ta"] = t
                r["name_ta_source"] = "google"
    for r in rows:
        if r["name_ta"] and "name_ta_source" not in r:
            r["name_ta_source"] = "osm"
        r.setdefault("name_ta_source", "")
    print("tamil names", sum(1 for r in rows if r["name_ta"]), file=sys.stderr)

    # 5b. elevation (Google Elevation API, 400 points/request)
    pts = [r for r in rows if r["lat"] is not None]
    for k in range(0, len(pts), 400):
        chunk = pts[k:k + 400]
        locs = "|".join(f'{r["lat"]:.5f},{r["lon"]:.5f}' for r in chunk)
        try:
            d = google("elevation", "https://maps.googleapis.com/maps/api/elevation/json?locations=" + locs)
            for r, e in zip(chunk, d.get("results", [])):
                r["elevation_m"] = round(e["elevation"], 1)
        except BudgetExceeded:
            pass
    for r in rows:
        r.setdefault("elevation_m", None)

    # 6. route shapes + route_stops
    by_route = collections.defaultdict(list)
    for i, o in enumerate(occ):
        by_route[o["route"]].append((o, occ_stop.get(i)))
    stop_by_id = {r["stop_id"]: r for r in rows}
    rs_rows, route_rows, shapes, shape_info = [], [], {}, {}
    far_stops = set()
    for code, r in routes.items():
        lst = sorted(by_route[code], key=lambda t: t[0]["stage"])
        located = [(o, sid) for o, sid in lst if stop_by_id[sid]["lat"] is not None and o["method"] != "route_extrapolated"
                   and stop_by_id[sid]["loc_method"] != "route_extrapolated"]
        shape_info[code] = {"used": len(located), "left_out": sum(1 for o, sid in lst if stop_by_id[sid]["lat"] is not None) - len(located),
                            "outliers": 0}
        legs_by_stage = {}
        cum_by_stage = {}
        length = None
        if len(located) >= 2:
            pts_ = [(stop_by_id[sid]["lat"], stop_by_id[sid]["lon"]) for o, sid in located]
            res = osrm_route(pts_, overview="full")
            if res:
                shapes[code] = res["geom"]
                cum = 0.0
                for k, (o, sid) in enumerate(located):
                    if k:
                        cum += res["legs"][k - 1] / 1000
                        legs_by_stage[o["stage"]] = res["legs"][k - 1] / 1000
                    cum_by_stage[o["stage"]] = cum
                length = cum
        prev_stage = None
        provinces, districts = [], []
        for o, sid in lst:
            st = stop_by_id[sid]
            gap = (o["stage"] - prev_stage) if prev_stage is not None else 0
            leg = legs_by_stage.get(o["stage"])
            flags = []
            if gap > 1:
                flags.append(f"source_stage_gap_{gap - 1}")
            if (code, o["stage"]) in fare_mismatch:
                flags.append("source_fare_corrected")
            prev_loc_stage = None
            if leg is not None:
                # stages since previous *located* stop
                prevs = [x for x in cum_by_stage if x < o["stage"]]
                if prevs:
                    g2 = o["stage"] - max(prevs)
                    if leg > 4.5 * g2 + 2 or (g2 >= 3 and leg < 0.4 * g2):
                        flags.append("leg_distance_outlier")
                        shape_info[code]["outliers"] += 1
            rs_rows.append({"route_id": code, "stage": o["stage"], "stop_id": sid, "name_si": o["name_si"],
                            "name_si_source": o["name_si_source"], "name_en": st["name_en"], "fare_lkr": o["fare"],
                            "cum_km": round(cum_by_stage[o["stage"]], 2) if o["stage"] in cum_by_stage else None,
                            "leg_km": round(leg, 2) if leg is not None else None,
                            "loc_method": "manual_review" if st["loc_method"] == "manual_review" else o["method"],
                            "loc_confidence": 1.0 if st["loc_method"] == "manual_review" else o["conf"],
                            "lat": st["lat"], "lon": st["lon"], "flags": ";".join(flags)})
            prev_stage = o["stage"]
            if st.get("province") and st["province"] not in provinces:
                provinces.append(st["province"])
            if st.get("district") and st["district"] not in districts:
                districts.append(st["district"])
        # found stops too far from the found stops around them, even in a straight line (the road is never
        # shorter): the place is likely a different place with the same name (e.g. route 032-008's Kirinda)
        mine = [x for x in rs_rows if x["route_id"] == code]
        found = [x for x in mine if x["lat"] is not None and x["loc_method"] not in ("route_interpolated", "route_extrapolated")]
        per_stage = [(cum_by_stage[x["stage"]] - cum_by_stage[p["stage"]]) / (x["stage"] - p["stage"])
                     for p, x in zip(found, found[1:])
                     if x["stage"] > p["stage"] and x["stage"] in cum_by_stage and p["stage"] in cum_by_stage]
        if len(found) >= 3 and per_stage:
            kps = sorted(per_stage)[len(per_stage) // 2]
            for k, x in enumerate(found):
                sides = []
                for j in (k - 1, k + 1):
                    if 0 <= j < len(found):
                        d = hav((x["lat"], x["lon"]), (found[j]["lat"], found[j]["lon"])) / 1000
                        e = abs(x["stage"] - found[j]["stage"]) * kps
                        sides.append(d > NEIGHBOUR_RATIO * e and d - e > NEIGHBOUR_EXCESS_KM)
                end = x["stage"] in (lst[0][0]["stage"], lst[-1][0]["stage"])
                if sides and all(sides) and (len(sides) == 2 or end):
                    x["flags"] = ";".join([f for f in x["flags"].split(";") if f] + ["far_from_neighbours"])
                    far_stops.add(x["stop_id"])
        # route attributes
        title = r["title"]
        parts = [p.strip() for p in re.split(r"\s+-\s+", title, maxsplit=1)]
        orig_si, dest_si = (parts + [""])[:2]
        via_si = r["via"] if r["via"] not in NO_VIA else ""
        via_list = re.sub(r"\s*හරහා\s*$", "", via_si)
        first, last = stop_by_id[lst[0][1]], stop_by_id[lst[-1][1]]
        code_base = re.match(r"^(\d+)", code).group(1) if re.match(r"^(\d+)", code) else code
        comps = code.split("/")
        conf = [o["conf"] for o, _ in lst]
        meth = collections.Counter(o["method"] for o, _ in lst)
        n_st = len(lst)
        max_stage = lst[-1][0]["stage"]
        route_rows.append({
            "route_id": code, "route_base": code_base,
            "route_type": ("combined" if "/" in code else "variant" if "-" in code else "base"),
            "component_routes": ";".join(comps), "origin_si": orig_si, "destination_si": dest_si,
            "origin_en": english_name(orig_si, parse_stop(orig_si)[0], "locality", None) if orig_si else "",
            "destination_en": english_name(dest_si, parse_stop(dest_si)[0], "locality", None) if dest_si else "",
            "via_si": via_list, "via_en": ", ".join(english_name(v.strip(), parse_stop(v.strip())[0], "locality", None) for v in re.split(r"[,،.]", via_list) if v.strip()),
            "first_stop_id": first["stop_id"], "last_stop_id": last["stop_id"],
            "n_stops_listed": n_st, "max_stage": max_stage, "source_stage_gaps": max_stage + 1 - n_st,
            "full_fare_lkr": lst[-1][0]["fare"],
            "full_fare_semi_luxury_lkr": fare_tab[lst[-1][0]["stage"]]["semi_luxury"],
            "full_fare_luxury_lkr": fare_tab[lst[-1][0]["stage"]]["luxury"], "length_km": round(length, 2) if length else None,
            "km_per_stage": round(length / max_stage, 3) if length and max_stage else None,
            "provinces": ";".join(provinces), "districts": ";".join(districts), "n_provinces": len(set(provinces)),
            "n_districts": len(set(districts)),
            "share_high_conf": round(sum(c >= 0.8 for c in conf) / n_st, 3),
            "share_located_from_source": round(sum(meth[m] for m in BASE_CONF) / n_st, 3),
            "share_interpolated": round((meth["route_interpolated"] + meth["route_extrapolated"]) / n_st, 3),
            "source_pages": ";".join(map(str, r["pages"])), "fare_effective_date": FARE_DATE,
        })
    # stops with a route appearance far from its neighbours: no longer "routes agree"
    for r in rows:
        if r["stop_id"] in far_stops and r["loc_method"] != "manual_review":
            ch = [c for c in r["loc_checks"].split(";") if c and c != "multi_route_agree"]
            r["loc_checks"] = ";".join(ch + ["neighbour_distance_outlier"])
    print("route stops far from their neighbours:", sum("far_from_neighbours" in x["flags"] for x in rs_rows),
          "stops:", len(far_stops), file=sys.stderr)

    # fare scale
    scale = {k: fare_tab[k]["normal"] for k in sorted(fare_tab)}

    # manual review status (verified / suspect / corrected / auto) for stops, route stops and routes
    reviews, resolutions = RL.load_reviews(), RL.load_resolutions()
    current = {r["stop_id"]: {"lat": r["lat"], "lon": r["lon"], "name_si": r["name_si"]} for r in rows}
    for x in rs_rows:
        current[f'{x["route_id"]}|{x["stage"]}'] = {"lat": x["lat"], "lon": x["lon"], "name_si": stop_by_id[x["stop_id"]]["name_si"]}
    status = RL.target_status(reviews, resolutions, current)
    for r in rows:
        st = status.get(r["stop_id"], {})
        r["review_status"] = st.get("review_status", "corrected" if r["_manual"] else "auto")
        if r["_manual"] and r["review_status"] == "auto":
            r["review_status"] = "corrected"
        r["loc_review"] = r["review_status"]
        r["last_reviewed"] = st.get("last_reviewed", "")
    for x in rs_rows:
        x["review_status"] = status.get(f'{x["route_id"]}|{x["stage"]}', {}).get("review_status", "")
    for r in route_rows:
        r["review_status"] = status.get(r["route_id"], {}).get("review_status", "auto")
    stale = [{"target_id": k, "review_ids": v["stale"]} for k, v in status.items() if v["stale"]]
    json.dump({"fixes": fix_log, "stale_verifications": stale, "n_reviews": len(reviews)},
              open(os.path.join(WORK, "review_applied.json"), "w"), ensure_ascii=False, indent=1)
    print(f"reviews: {len(reviews)}, stale verifications: {sum(len(s['review_ids']) for s in stale)}", file=sys.stderr)

    # decision log (dataset/provenance/)
    prov = provenance.build(occ, occ_stop, rows, merge_edges, routes, route_rows, shape_info, EXONYM)
    for r in rows:
        r.pop("_rep", None); r.pop("_name_en_source", None); r.pop("_manual", None)
    print("provenance", {k: len(v) for k, v in prov.items()}, file=sys.stderr)
    json.dump({"provenance": prov, "stops": rows, "route_stops": rs_rows, "routes": route_rows, "shapes": {k: [[round(a, 6), round(b, 6)] for a, b in v] for k, v in shapes.items()},
               "fare_scale": scale, "fare_tables": {k: fare_tab[k] for k in sorted(fare_tab)},
               "fare_table_source": os.path.relpath(fare_path, ROOT), "fare_mismatches": list(fare_mismatch.values())}, open(os.path.join(WORK, "dataset_build.json"), "w"), ensure_ascii=False)
    # only a completed build updates the permanent id history
    id_reg.save()
    json.dump(id_report, open(os.path.join(WORK, "stop_id_changes.json"), "w"), ensure_ascii=False, indent=1)
    print("built", len(rows), "stops", len(rs_rows), "route_stops", len(route_rows), "routes", len(shapes), "shapes", file=sys.stderr)


if __name__ == "__main__":
    main()
