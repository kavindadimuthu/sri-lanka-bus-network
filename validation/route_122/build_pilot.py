#!/usr/bin/env python3
"""Geocode the stops of NTC route 122 (Colombo - Embilipitiya) and build the route geometry.

Pipeline
  1. Geocode a set of confident "anchor" towns (Google Places Text Search).
  2. Route through the anchors with OSRM (OpenStreetMap road data) -> corridor polyline.
  3. For every stop, estimate where it should be along the corridor (interpolating fare
     between anchors), then search Google Places + Geocoding near that spot.
  4. Keep candidates that lie on the corridor; choose one per stop with a DP that forces
     stops to appear in order along the road.
  5. Stops with no good candidate are placed by interpolating along the road by fare.
  6. Route again with OSRM through every final stop -> final route geometry.

Pilot run that produced the independent check positions for route 122 (validation/route_122/).
Input: stops_source.csv (hand transcription of the PDF). Output: stops_pilot.geojson.
API responses are cached in the project cache/ folder.
"""
import csv, json, math, os, sys, time, hashlib, re, difflib
import urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DATA = HERE
CACHE = os.path.join(ROOT, "cache")
os.makedirs(CACHE, exist_ok=True)


def load_key():
    k = os.environ.get("GOOGLE_MAPS_API_KEY")
    if k:
        return k
    with open(os.path.join(ROOT, ".env")) as f:
        for line in f:
            if line.startswith("GOOGLE_MAPS_API_KEY="):
                return line.split("=", 1)[1].strip()
    sys.exit("GOOGLE_MAPS_API_KEY not set")


KEY = load_key()


def http_json(url, cache=True):
    h = hashlib.sha1(url.replace(KEY, "KEY").encode()).hexdigest()
    p = os.path.join(CACHE, h + ".json")
    if cache and os.path.exists(p):
        with open(p) as f:
            return json.load(f)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "route122-mapper/0.1"})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            break
        except Exception as e:  # noqa
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))
    if cache:
        with open(p, "w") as f:
            json.dump(d, f)
    return d


# ---------------------------------------------------------------- geometry
R = 6371008.8


def hav(a, b):
    """a, b = (lat, lng). metres."""
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    x = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(x))


class Line:
    def __init__(self, pts):  # pts: list of (lat, lng)
        self.pts = pts
        self.cum = [0.0]
        for i in range(1, len(pts)):
            self.cum.append(self.cum[-1] + hav(pts[i - 1], pts[i]))
        self.length = self.cum[-1]

    def project(self, p, lo=0.0, hi=None):
        """-> (chainage m, offset m, (lat,lng)) of nearest point, optionally within a chainage window."""
        best = None
        kx = math.cos(math.radians(p[0])) * R * math.pi / 180
        ky = R * math.pi / 180
        for i in range(len(self.pts) - 1):
            if hi is not None and self.cum[i] > hi:
                break
            if self.cum[i + 1] < lo:
                continue
            a, b = self.pts[i], self.pts[i + 1]
            ax, ay = (a[1] - p[1]) * kx, (a[0] - p[0]) * ky
            bx, by = (b[1] - p[1]) * kx, (b[0] - p[0]) * ky
            dx, dy = bx - ax, by - ay
            L2 = dx * dx + dy * dy
            t = 0.0 if L2 == 0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / L2))
            cx, cy = ax + t * dx, ay + t * dy
            d = math.hypot(cx, cy)
            if best is None or d < best[1]:
                seg = self.cum[i + 1] - self.cum[i]
                best = (self.cum[i] + t * seg, d, (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        return best

    def at(self, ch):
        ch = max(0.0, min(self.length, ch))
        lo, hi = 0, len(self.cum) - 1
        while hi - lo > 1:
            m = (lo + hi) // 2
            if self.cum[m] <= ch:
                lo = m
            else:
                hi = m
        seg = self.cum[hi] - self.cum[lo]
        t = 0 if seg == 0 else (ch - self.cum[lo]) / seg
        a, b = self.pts[lo], self.pts[hi]
        return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))


def osrm_route(points):
    """points: list of (lat,lng). Returns (list of (lat,lng), legs)."""
    coords = ";".join(f"{p[1]:.6f},{p[0]:.6f}" for p in points)
    url = (f"https://router.project-osrm.org/route/v1/driving/{coords}"
           f"?overview=full&geometries=geojson&steps=false&continue_straight=true")
    d = http_json(url)
    if d.get("code") != "Ok":
        raise RuntimeError(d)
    r = d["routes"][0]
    return [(c[1], c[0]) for c in r["geometry"]["coordinates"]], r["legs"]


def osrm_route_chunked(points, chunk=40):
    out, legs = [], []
    i = 0
    while i < len(points) - 1:
        part = points[i:i + chunk + 1]
        g, l = osrm_route(part)
        out.extend(g if not out else g[1:])
        legs.extend(l)
        i += chunk
    return out, legs


# ---------------------------------------------------------------- google
def places_text(query, loc=None, radius=None):
    q = {"query": query, "region": "lk", "key": KEY}
    if loc:
        q["location"] = f"{loc[0]:.6f},{loc[1]:.6f}"
        q["radius"] = str(int(radius or 5000))
    d = http_json("https://maps.googleapis.com/maps/api/place/textsearch/json?" + urllib.parse.urlencode(q))
    out = []
    for r in d.get("results", []):
        g = r["geometry"]["location"]
        out.append({"name": r.get("name"), "lat": g["lat"], "lng": g["lng"], "types": r.get("types", []),
                    "address": r.get("formatted_address", ""), "place_id": r.get("place_id"),
                    "source": "google_places", "query": query})
    return out


def geocode(query, loc=None, span=0.08):
    q = {"address": query + ", Sri Lanka", "region": "lk", "key": KEY}
    if loc:
        q["bounds"] = f"{loc[0]-span},{loc[1]-span}|{loc[0]+span},{loc[1]+span}"
    d = http_json("https://maps.googleapis.com/maps/api/geocode/json?" + urllib.parse.urlencode(q))
    out = []
    for r in d.get("results", []):
        if r.get("partial_match") and "route" in r.get("types", []):
            continue
        g = r["geometry"]["location"]
        out.append({"name": r["address_components"][0]["long_name"], "lat": g["lat"], "lng": g["lng"],
                    "types": r.get("types", []), "address": r.get("formatted_address", ""),
                    "place_id": r.get("place_id"), "source": "google_geocode", "query": query})
    return out


# ---------------------------------------------------------------- matching
GENERIC = {"junction", "bus", "stand", "stop", "school", "temple", "town", "post", "km", "culvert",
           "bridge", "bend", "the", "road", "colombo", "sri", "lanka", "maha", "vidyalaya", "camp",
           "army", "depot", "hospital", "centre", "multimodal", "th", "rd", "garden", "aluth"}


def norm(t):
    """Fold common Sinhala-transliteration variants: th/t, dh/d, v/w, doubled letters, long vowels."""
    t = t.replace("th", "t").replace("dh", "d").replace("v", "w").replace("ee", "i").replace("oo", "u")
    return re.sub(r"(.)\\1+", r"\\1", t)


def tokens(s):
    return {norm(t) for t in re.findall(r"[a-z]+", s.lower()) if t not in GENERIC and len(t) > 2}


def name_sim(stop, cand):
    # only the stop's own name counts - the town names in the search hints would match anything nearby
    st = tokens(re.sub(r"\\(.*?\\)", "", stop["name_en"]))
    ct = tokens(cand["name"] + " " + cand["address"].split(",")[0])
    if not st or not ct:
        return 0.0
    return max(difflib.SequenceMatcher(None, a, b).ratio() for a in st for b in ct)


def main():
    with open(os.path.join(DATA, "stops_source.csv")) as f:
        stops = list(csv.DictReader(f))
    for s in stops:
        s["seq"] = int(s["seq"]); s["fare"] = float(s["fare_lkr"])

    # 1. anchors -------------------------------------------------------
    # (query, approximate location hint) - the hint only biases the search; results must fall within 6 km of it
    anchor_q = {0: ("Bastian Mawatha Bus Stand Colombo", (6.934, 79.855)), 1: ("Gamini Hall Junction Colombo", (6.927, 79.861)),
                2: ("Town Hall Colombo 7", (6.916, 79.864)), 3: ("Thimbirigasyaya Junction Colombo", (6.894, 79.870)),
                4: ("Kirulapone Junction", (6.879, 79.874)), 5: ("Nugegoda Junction", (6.872, 79.890)),
                8: ("Maharagama Junction", (6.848, 79.926)), 10: ("Kottawa Junction", (6.842, 79.962)),
                12: ("Homagama Junction", (6.843, 80.002)),
                18: ("Meepe Junction", (6.859, 80.091)), 25: ("Kosgama Junction", (6.940, 80.136)),
                30: ("Avissawella bus stand", (6.952, 80.212)),
                37: ("Eheliyagoda bus stand", (6.852, 80.264)), 46: ("Kuruwita bus stand", (6.776, 80.367)),
                52: ("Ratnapura bus stand", (6.683, 80.402)),
                63: ("Pelmadulla bus stand", (6.625, 80.542)), 67: ("Kahawatta bus stand", (6.583, 80.573)),
                75: ("Godakawela bus stand", (6.504, 80.646)),
                79: ("Pallebedda bus stand", (6.482, 80.708)), 85: ("Kolambageara", (6.418, 80.780)),
                86: ("Udawalawa Junction", (6.411, 80.796)),
                92: ("Embilipitiya bus stand", (6.332, 80.857))}
    anchors = {}
    for seq, (q, hint) in anchor_q.items():
        c = [x for x in places_text(q, hint, 3000) + geocode(q, hint, 0.05) if hav(hint, (x["lat"], x["lng"])) < 6000]
        if not c:
            sys.exit(f"anchor {seq} {q} not found near hint")
        anchors[seq] = c[0]
        print(f"anchor {seq:>2} {q:40s} -> {c[0]['name']} ({c[0]['lat']:.5f},{c[0]['lng']:.5f})")
    aseq = sorted(anchors)
    corridor_pts, _ = osrm_route([(anchors[s]["lat"], anchors[s]["lng"]) for s in aseq])
    corridor = Line(corridor_pts)
    print(f"corridor length {corridor.length/1000:.1f} km")

    ach = {}
    lo = 0
    for s in aseq:
        pr = corridor.project((anchors[s]["lat"], anchors[s]["lng"]), lo=max(0, lo - 500))
        ach[s] = pr[0]; lo = pr[0]

    def expected_ch(stop):
        f = stop["fare"]
        for a, b in zip(aseq, aseq[1:]):
            fa, fb = stops[a]["fare"], stops[b]["fare"]
            if fa <= f <= fb:
                t = 0 if fb == fa else (f - fa) / (fb - fa)
                return ach[a] + t * (ach[b] - ach[a])
        return ach[aseq[-1]]

    # 2. candidates ----------------------------------------------------
    for s in stops:
        s["exp_ch"] = expected_ch(s)
        loc = corridor.at(s["exp_ch"])
        cands = []
        for q in s["queries"].split("|"):
            cands += places_text(q, loc, 6000)
            cands += geocode(q, loc)
        seen, keep = set(), []
        for c in cands:
            k = (round(c["lat"], 5), round(c["lng"], 5))
            if k in seen:
                continue
            seen.add(k)
            pr = corridor.project((c["lat"], c["lng"]))
            c["ch"], c["off"], c["snap"] = pr
            c["sim"] = name_sim(s, c)
            # admissible: near the road, name-related, not wildly far from where the fare says it should be
            if c["off"] <= 300 and c["sim"] >= 0.8 and abs(c["ch"] - s["exp_ch"]) <= 8000:
                transit = any(t in c["types"] for t in ("transit_station", "bus_station"))
                c["score"] = (2.0 * c["sim"] + (0.4 if transit else 0) - c["off"] / 400
                              - abs(c["ch"] - s["exp_ch"]) / 6000)
                keep.append(c)
        s["cands"] = sorted(keep, key=lambda c: -c["score"])[:8]
        if s["seq"] in anchors:  # anchors are fixed
            a = dict(anchors[s["seq"]])
            a["ch"], a["off"], a["snap"] = corridor.project((a["lat"], a["lng"]), lo=max(0, ach[s["seq"]] - 1000))
            a["sim"], a["score"] = 1.0, 100.0
            s["cands"] = [a]

    # 3. DP for monotone ordering -------------------------------------
    NONE_SCORE = 0.0
    n = len(stops)
    # state: (i, j) j=-1 means unresolved. Track last resolved chainage via backpointers.
    best = [{} for _ in range(n)]  # best[i][j] = (score, prev_state, last_ch)
    for i, s in enumerate(stops):
        opts = ([] if s["seq"] in anchors else [(-1, None)]) + [(j, c) for j, c in enumerate(s["cands"])]
        for j, c in opts:
            cand_best = None
            prev_states = [(None, (0.0, None, -1e9))] if i == 0 else list(best[i - 1].items())
            for pj, (psc, _, plast) in prev_states:
                if c is None:
                    sc, last = psc + NONE_SCORE, plast
                else:
                    if c["ch"] < plast + 50:  # must move forward along the road
                        continue
                    sc, last = psc + c["score"], c["ch"]
                if cand_best is None or sc > cand_best[0]:
                    cand_best = (sc, pj, last)
            if cand_best:
                best[i][j] = cand_best
    # backtrack
    j = max(best[-1], key=lambda k: best[-1][k][0])
    choice = [None] * n
    for i in range(n - 1, -1, -1):
        choice[i] = j
        j = best[i][j][1]

    # 4. place stops ---------------------------------------------------
    for i, s in enumerate(stops):
        j = choice[i]
        if j is not None and j >= 0:
            c = s["cands"][j]
            s.update(method="geocoded", ch=c["ch"], raw=(c["lat"], c["lng"]), match=c)
        else:
            s.update(method="interpolated", ch=None, raw=None, match=None)
    resolved = [i for i, s in enumerate(stops) if s["ch"] is not None]
    for i, s in enumerate(stops):
        if s["ch"] is None:
            a = max([k for k in resolved if k < i], default=None)
            b = min([k for k in resolved if k > i], default=None)
            if a is None or b is None:
                s["ch"] = s["exp_ch"]
            else:
                fa, fb = stops[a]["fare"], stops[b]["fare"]
                t = (s["fare"] - fa) / (fb - fa) if fb != fa else 0.5
                s["ch"] = stops[a]["ch"] + t * (stops[b]["ch"] - stops[a]["ch"])
    for s in stops:
        s["pt"] = corridor.at(s["ch"])

    # 5. final route through every stop -------------------------------
    route_pts, legs = osrm_route_chunked([s["pt"] for s in stops])
    route = Line(route_pts)

    # outputs ----------------------------------------------------------
    cum_km = [0.0]
    for l in legs:
        cum_km.append(cum_km[-1] + l["distance"] / 1000)
    feats = []
    rows = []
    for i, s in enumerate(stops):
        leg_km = 0 if i == 0 else legs[i - 1]["distance"] / 1000
        m = s["match"]
        props = {
            "seq": s["seq"], "fare_lkr": s["fare"], "name_si": s["name_si"], "name_en": s["name_en"],
            "method": s["method"], "chainage_km": round(cum_km[i], 2),
            "from_prev_km": round(leg_km, 2),
            "matched_name": m["name"] if m else None, "matched_source": m["source"] if m else None,
            "place_id": m["place_id"] if m else None,
            "offset_from_road_m": round(m["off"]) if m else None,
            "raw_lat": round(s["raw"][0], 6) if s["raw"] else None,
            "raw_lng": round(s["raw"][1], 6) if s["raw"] else None,
        }
        feats.append({"type": "Feature", "properties": props,
                      "geometry": {"type": "Point", "coordinates": [round(s["pt"][1], 6), round(s["pt"][0], 6)]}})
        rows.append({**props, "lat": round(s["pt"][0], 6), "lng": round(s["pt"][1], 6)})
    with open(os.path.join(DATA, "stops_pilot.geojson"), "w") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False, indent=1)
    print(f"\nfinal route {route.length/1000:.1f} km")
    for s, r in zip(stops, rows):
        flag = ""
        if r["from_prev_km"] > 2.5 * max(0.3, hav(s["pt"], stops[max(0, s['seq']-1)]["pt"]) / 1000) and s["seq"]:
            flag = "  <-- detour?"
        print(f"{s['seq']:>2} {s['method'][:4]} {r['chainage_km']:7.2f}km +{r['from_prev_km']:5.2f} "
              f"{s['name_en'][:32]:32s} <- {(r['matched_name'] or '')[:40]}{flag}")


if __name__ == "__main__":
    main()
