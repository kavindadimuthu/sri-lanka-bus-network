#!/usr/bin/env python3
"""Shared helpers: paths, geometry, local OSRM, Google API client with a hard monthly budget ledger."""
import json, math, os, time, hashlib, urllib.request, urllib.parse, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, "work")
CACHE = os.path.join(ROOT, "cache")
os.makedirs(WORK, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
OSRM = os.environ.get("OSRM_URL", "http://127.0.0.1:5000")
# Normal-fare buses do not use expressways: every route request excludes highway=motorway.
# Ordinary roads mis-tagged as motorway are fixed in osm_routing_overrides.py before the router is built.
OSRM_EXCLUDE = os.environ.get("OSRM_EXCLUDE", "motorway")
R = 6371008.8


def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    x = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(min(1.0, math.sqrt(x)))


class Line:
    def __init__(self, pts):
        self.pts = pts
        self.cum = [0.0]
        for i in range(1, len(pts)):
            self.cum.append(self.cum[-1] + hav(pts[i - 1], pts[i]))
        self.length = self.cum[-1]

    def project(self, p, lo=0.0, hi=None):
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
            d = math.hypot(ax + t * dx, ay + t * dy)
            if best is None or d < best[1]:
                best = (self.cum[i] + t * (self.cum[i + 1] - self.cum[i]), d,
                        (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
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


def http_json(url, data=None, headers=None, timeout=60, cache=True, cache_key=None):
    key = cache_key or (url + (json.dumps(data, sort_keys=True) if data is not None else ""))
    h = hashlib.sha1(key.encode()).hexdigest()
    p = os.path.join(CACHE, h[:2], h + ".json")
    if cache and os.path.exists(p):
        with open(p) as f:
            return json.load(f), True
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers=headers or {}, method="POST" if body else "GET")
    last = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                d = json.load(r)
            break
        except urllib.error.HTTPError as e:
            try:
                d = json.loads(e.read() or b"{}")
            except Exception:
                d = {"error": {"code": e.code}}
            if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(2 * (attempt + 1)); continue
            break
        except Exception as e:
            last = e
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))
    if cache:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w") as f:
            json.dump(d, f)
    return d, False


# ---------------------------------------------------------------- OSRM (local)
def osrm_route(points, overview="full"):
    coords = ";".join(f"{p[1]:.6f},{p[0]:.6f}" for p in points)
    url = f"{OSRM}/route/v1/driving/{coords}?overview={overview}&geometries=geojson&steps=false&continue_straight=false"
    if OSRM_EXCLUDE:
        url += f"&exclude={OSRM_EXCLUDE}"
    d, _ = http_json(url, cache=False)
    if d.get("code") != "Ok":
        return None
    r = d["routes"][0]
    return {"geom": [(c[1], c[0]) for c in r["geometry"]["coordinates"]] if overview != "false" else None,
            "legs": [l["distance"] for l in r["legs"]], "distance": r["distance"],
            "snapped": [(w["location"][1], w["location"][0]) for w in d["waypoints"]],
            "snap_dist": [w.get("distance", 0) for w in d["waypoints"]]}


def osrm_nearest(p):
    d, _ = http_json(f"{OSRM}/nearest/v1/driving/{p[1]:.6f},{p[0]:.6f}?number=1" + (f"&exclude={OSRM_EXCLUDE}" if OSRM_EXCLUDE else ""), cache=False)
    if d.get("code") != "Ok":
        return None
    w = d["waypoints"][0]
    return (w["location"][1], w["location"][0]), w.get("distance", 0), w.get("name", "")


# ---------------------------------------------------------------- Google with budget ledger
def load_key():
    k = os.environ.get("GOOGLE_MAPS_API_KEY")
    if k:
        return k
    with open(os.path.join(ROOT, ".env")) as f:
        for line in f:
            if line.startswith("GOOGLE_MAPS_API_KEY="):
                return line.split("=", 1)[1].strip()


# free monthly caps (Google Maps Platform pricing, global) and the share we allow ourselves
FREE_CAP = {"geocoding": 10000, "places_textsearch_legacy": 5000, "places_textsearch_pro": 5000,
            "places_textsearch_ids": 10 ** 9, "place_details_essentials": 10000, "nearby_search_pro": 5000,
            "directions": 10000, "routes_essentials": 10000, "routes_pro": 5000, "elevation": 10000,
            "place_details_pro": 5000}
SAFETY = 0.90
LEDGER = os.path.join(ROOT, "google_usage_ledger.json")
_lock = threading.Lock()


class BudgetExceeded(Exception):
    pass


def _ledger():
    month = time.strftime("%Y-%m")
    if os.path.exists(LEDGER):
        L = json.load(open(LEDGER))
    else:
        L = {}
    L.setdefault(month, {})
    return L, month


def budget_left(sku):
    L, m = _ledger()
    return int(FREE_CAP[sku] * SAFETY) - L[m].get(sku, 0)


def google(sku, url, data=None, fieldmask=None):
    """Call a Google API, cached; counts only non-cached calls against the monthly free cap."""
    key = load_key()
    headers = {"Content-Type": "application/json"}
    if fieldmask is not None:
        headers["X-Goog-Api-Key"] = key
        headers["X-Goog-FieldMask"] = fieldmask
    full = url if fieldmask is not None else (url + ("&" if "?" in url else "?") + "key=" + key)
    ck = sku + "|" + url + "|" + (json.dumps(data, sort_keys=True) if data else "") + "|" + (fieldmask or "")
    h = hashlib.sha1(ck.encode()).hexdigest()
    p = os.path.join(CACHE, h[:2], h + ".json")
    if os.path.exists(p):
        return json.load(open(p))
    with _lock:
        L, m = _ledger()
        used = L[m].get(sku, 0)
        if used >= int(FREE_CAP[sku] * SAFETY):
            raise BudgetExceeded(sku)
        L[m][sku] = used + 1
        json.dump(L, open(LEDGER, "w"), indent=1)
    d, _ = http_json(full, data=data, headers=headers, cache=False)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(d, open(p, "w"))
    return d


def record_prior_usage(month, counts):
    L, _ = _ledger()
    L.setdefault(month, {})
    for k, v in counts.items():
        L[month][k] = max(L[month].get(k, 0), v)
    json.dump(L, open(LEDGER, "w"), indent=1)
