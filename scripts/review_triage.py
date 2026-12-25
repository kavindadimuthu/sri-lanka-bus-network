#!/usr/bin/env python3
"""Prepare the manual reviews for a release -> review/triage_report.md

For every open suspect / suggestion (no decision yet, or needs_info):
  - what was reviewed, by whom, reasons and note, current vs suggested values, map links
  - automatic checks of a suggestion: distance moved, distance to each route's road, whether the distance to the
    previous / next stop fits the fare stages, OSM places with a similar name nearby
  - research for a suspect: OSM places with a similar name near the stop
Also lists stale verifications (data changed after it was verified) and the fixes the last build applied.

Decide each item with scripts/review_resolve.py, then rebuild. No Google calls are made here.
"""
import collections, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK, hav, Line
import review_lib as RL
from stop_ids import release_label
from sinhala_text import key_lat, romanise
from rapidfuzz import fuzz

D = json.load(open(os.path.join(WORK, "dataset_build.json")))
stops = {s["stop_id"]: s for s in D["stops"]}
rs = collections.defaultdict(list)
for x in D["route_stops"]:
    rs[x["route_id"]].append(x)
for v in rs.values():
    v.sort(key=lambda x: x["stage"])
shapes = {c: Line([tuple(p) for p in pts]) for c, pts in D["shapes"].items() if len(pts) >= 2}
feats = json.load(open(os.path.join(WORK, "osm_features.json")))
applied = json.load(open(os.path.join(WORK, "review_applied.json"))) if os.path.exists(os.path.join(WORK, "review_applied.json")) else {}
reviews, resolutions = RL.load_reviews(), RL.load_resolutions()


def links(lat, lon):
    return (f"[Google Maps](https://www.google.com/maps/search/?api=1&query={lat},{lon}) · "
            f"[Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint={lat},{lon}) · "
            f"[OSM](https://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=18/{lat}/{lon})")


def nearby_names(p, names, radius_m=2000, n=4):
    keys = [key_lat(romanise(x)) if any("඀" <= ch <= "෿" for ch in x) else key_lat(x) for x in names if x]
    out = []
    for f in feats:
        if abs(f["lat"] - p[0]) > 0.03 or abs(f["lon"] - p[1]) > 0.03:
            continue
        d = hav(p, (f["lat"], f["lon"]))
        if d > radius_m:
            continue
        cand = [v for k, v in f["names"].items() if k in ("name", "name:en", "name:si")]
        best = 0
        for c in cand:
            ck = key_lat(romanise(c)) if any("඀" <= ch <= "෿" for ch in c) else key_lat(c)
            for k in keys:
                if k and ck:
                    best = max(best, fuzz.ratio(k, ck), fuzz.partial_ratio(k, ck) if min(len(k), len(ck)) >= 4 else 0)
        if best >= 80:
            out.append((best, d, f))
    out.sort(key=lambda x: (-x[0], x[1]))
    return [f'{(f["names"].get("name:en") or f["names"].get("name") or "?")} ({f["cat"]}, {round(d)} m, osm {f["k"]}/{f["id"]})'
            for _, d, f in out[:n]]


def route_checks(p, route_stage_pairs):
    """distance to road + fit with neighbours, per route"""
    lines = []
    for c, stage in route_stage_pairs:
        L = shapes.get(c)
        rows = rs.get(c, [])
        idx = next((k for k, x in enumerate(rows) if x["stage"] == stage), None)
        parts = [f"route {c} stage {stage}:"]
        if L:
            pr = L.project(p)
            parts.append(f"{round(pr[1])} m from the route's road" + (" ⚠" if pr and pr[1] > 150 else " ✓") if pr else "road unknown")
        if idx is not None:
            for nb, lbl in ((idx - 1, "previous"), (idx + 1, "next")):
                if 0 <= nb < len(rows) and rows[nb]["lat"] is not None:
                    gap = abs(rows[nb]["stage"] - stage)
                    d = hav(p, (rows[nb]["lat"], rows[nb]["lon"])) / 1000 * 1.3
                    ratio = d / (2.0 * max(gap, 1))
                    parts.append(f"{lbl} stop ~{d:.1f} km for {gap} stage(s)" + (" ✓" if 0.3 <= ratio <= 2.2 else " ⚠"))
        lines.append(" ".join(parts))
    return lines


def target_info(tt, tid):
    if tt == "stop":
        s = stops.get(tid)
        if not s:
            return None, [], f"stop {tid} (no longer in the data)"
        pairs = [(x["route_id"], x["stage"]) for c in s["route_ids"].split(";") for x in rs.get(c, []) if x["stop_id"] == tid]
        return s, pairs, f"stop {tid} · {s['name_si']} / {s['name_en']} · {s['stop_type']} · {s['loc_method']} ({s['loc_confidence_class']})"
    if tt == "route_stop":
        c, st = tid.rsplit("|", 1)
        x = next((x for x in rs.get(c, []) if x["stage"] == int(st)), None)
        if not x:
            return None, [], f"route stop {tid} (no longer in the data)"
        s = stops.get(x["stop_id"])
        return s, [(c, int(st))], f"route {c} stage {st} · stop {x['stop_id']} · {s['name_si']} / {s['name_en']}"
    r = next((r for r in D["routes"] if r["route_id"] == tid), None)
    return None, [], f"route {tid}" + (f" · {r['origin_en']} – {r['destination_en']} · {r['km_per_stage']} km/stage" if r else " (no longer in the data)")


open_items = [r for r in reviews if r["verdict"] in ("suspect", "suggest")
              and (r["review_id"] not in resolutions or resolutions[r["review_id"]]["status"] == "needs_info")]
out = [f"# Review triage report\n", f"Dataset version {release_label()} · {len(reviews)} reviews · "
       f"{len(open_items)} open · {sum(1 for r in reviews if r['verdict'] == 'verified')} verifications\n",
       "Decide each open item with `python scripts/review_resolve.py <review_id> accept|reject|needs-info --reason \"...\"` "
       "(add `--lat/--lon/--name-en/...` to accept with different values), then rebuild.\n"]

for kind in ("suggest", "suspect"):
    items = [r for r in open_items if r["verdict"] == kind]
    out.append(f"\n## {'Suggested fixes' if kind == 'suggest' else 'Suspects'} ({len(items)})\n")
    for r in items:
        s, pairs, label = target_info(r["target_type"], r["target_id"])
        res = resolutions.get(r["review_id"])
        out.append(f"\n### {r['review_id']} · {label}\n")
        out.append(f"- by **{r['reviewer'] or 'anonymous'}** on {r['created_utc'][:10]} (data {r['dataset_version']})"
                   + (" · in random sample" if r.get("sample") == "1" else "") + (f" · earlier decision: needs info ({res['reason']})" if res else ""))
        if r["reasons"]:
            out.append("- reasons: " + ", ".join(RL.REASONS.get(x, x) for x in r["reasons"].split(";")))
        if r["note"]:
            out.append(f"- note: “{r['note']}”")
        if s:
            out.append(f"- current: {s['lat']}, {s['lon']} · {links(s['lat'], s['lon'])}")
            if r.get("snap_lat") and s["lat"] is not None:
                moved = hav((float(r["snap_lat"]), float(r["snap_lon"])), (s["lat"], s["lon"]))
                if moved > RL.STALE_M:
                    out.append(f"- ⚠ the stop has moved {round(moved)} m since this review")
        if kind == "suggest":
            sug = {k[4:]: r[k] for k in ("sug_name_si", "sug_name_en", "sug_name_ta", "sug_stop_type", "sug_same_as") if r.get(k)}
            if sug:
                out.append("- suggested: " + ", ".join(f"{k} → **{v}**" for k, v in sug.items()))
            if r.get("sug_separate"):
                out.append("- suggested: **different places were merged into this stop** (see note)")
            if r.get("sug_lat"):
                p = (float(r["sug_lat"]), float(r["sug_lon"]))
                out.append(f"- suggested position: {p[0]}, {p[1]} · {links(*p)}" + (f" · moved {round(hav(p, (s['lat'], s['lon'])))} m" if s and s['lat'] is not None else ""))
                for line in route_checks(p, pairs):
                    out.append(f"  - check: {line}")
            if r.get("sug_same_as"):
                o = stops.get(r["sug_same_as"])
                if o and s:
                    out.append(f"  - check: {r['sug_same_as']} is {o['name_si']} / {o['name_en']}, {round(hav((s['lat'], s['lon']), (o['lat'], o['lon'])))} m away"
                               + (" ✓ same name" if o["name_si"] == s["name_si"] else " · different name"))
                elif not o:
                    out.append(f"  - check: ⚠ stop {r['sug_same_as']} no longer exists")
            names = [r.get("sug_name_en"), r.get("sug_name_si")] or []
            p = (float(r["sug_lat"]), float(r["sug_lon"])) if r.get("sug_lat") else ((s["lat"], s["lon"]) if s else None)
            if p and any(names):
                nb = nearby_names(p, [n for n in names if n])
                out.append("  - check: OSM places with that name nearby: " + ("; ".join(nb) if nb else "none found"))
        elif s and s["lat"] is not None:
            nb = nearby_names((s["lat"], s["lon"]), [s["name_si"], s["name_en"]], radius_m=3000, n=5)
            out.append("- research: OSM places with a similar name within 3 km: " + ("; ".join(nb) if nb else "none found"))
            for line in route_checks((s["lat"], s["lon"]), pairs[:4]):
                out.append(f"  - current position, {line}")

stale = applied.get("stale_verifications", [])
out.append(f"\n## Stale verifications ({sum(len(x['review_ids']) for x in stale)})\n")
out.append("The data changed (moved more than 25 m or renamed) after these were verified, so they no longer count. Re-check them.\n")
for x in stale:
    out.append(f"- {x['target_id']}: {', '.join(x['review_ids'])}")
fx = applied.get("fixes", [])
out.append(f"\n## Fixes applied by the last build ({sum(f['applied'] for f in fx)} applied, {sum(not f['applied'] for f in fx)} not applied)\n")
for f in fx:
    out.append(f"- {f['review_id']}: {'applied' if f['applied'] else '**not applied**'} – {f['what']}")

os.makedirs(RL.REVIEW_DIR, exist_ok=True)
path = os.path.join(RL.REVIEW_DIR, "triage_report.md")
open(path, "w", encoding="utf-8").write("\n".join(out) + "\n")
print(f"triage: {len(open_items)} open items, {sum(len(x['review_ids']) for x in stale)} stale verifications -> {path}")
