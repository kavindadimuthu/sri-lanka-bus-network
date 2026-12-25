#!/usr/bin/env python3
"""Permanent stop IDs.

`registry/stop_ids.csv` is the memory of every stop ID ever published. Each build matches its
stops against it, so an ID keeps pointing at the same physical stop across releases:

  pass 1  same Sinhala name (exact)       within 2,500 m   (estimated stops can drift ~2 km)
  pass 2  same name ignoring punctuation   within 2,500 m
  pass 3  any name (a respelling/rename)   within    75 m

Matching is one-to-one, closest pairs first. Unmatched build stops get new IDs (max + 1).
Registry entries no longer produced are marked `retired`; their IDs are never reused.
A retired ID comes back to `active` if a later build produces that stop again.

Usage from the build:
    reg = Registry.load(); ids, report = reg.assign(cands, release); ...; reg.save()
Run directly to seed the registry from work/dataset_build.json (first release only):
    python scripts/stop_ids.py --seed
"""
import csv, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, WORK, hav

REG_PATH = os.path.join(ROOT, "registry", "stop_ids.csv")
FIELDS = ["stop_id", "name_si", "lat", "lon", "status", "first_release", "last_release"]
PASSES = [("exact", 2500.0), ("key", 2500.0), ("any", 75.0)]


def release_label():
    v = os.environ.get("DATASET_VERSION")
    if v:
        return v.strip()
    p = os.path.join(ROOT, "VERSION")
    return open(p).read().strip() if os.path.exists(p) else "unversioned"


def _key(s):
    return re.sub(r"[‍‌\s\.\-/,()]", "", s or "")


def _num(sid):
    return int(sid[2:])


class Registry:
    def __init__(self, rows, path=REG_PATH):
        self.rows = rows
        self.path = path

    @classmethod
    def load(cls, path=REG_PATH):
        if not os.path.exists(path):
            return cls([], path)
        with open(path, newline="", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        for r in rows:
            r["lat"] = float(r["lat"]) if r["lat"] else None
            r["lon"] = float(r["lon"]) if r["lon"] else None
        return cls(rows, path)

    def save(self):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        tmp = self.path + ".tmp"
        with open(tmp, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=FIELDS)
            w.writeheader()
            for r in sorted(self.rows, key=lambda r: _num(r["stop_id"])):
                w.writerow({**r, "lat": "" if r["lat"] is None else f'{r["lat"]:.6f}',
                            "lon": "" if r["lon"] is None else f'{r["lon"]:.6f}'})
        os.replace(tmp, self.path)

    def assign(self, cands, release):
        """cands: list of (name_si, (lat, lon) | None). Returns (ids, report)."""
        ids = [None] * len(cands)
        free = set(range(len(self.rows)))
        for mode, maxd in PASSES:
            pairs = []
            for i, (name, pos) in enumerate(cands):
                if ids[i] is not None:
                    continue
                for j in free:
                    r = self.rows[j]
                    if mode == "exact" and r["name_si"] != name:
                        continue
                    if mode == "key" and _key(r["name_si"]) != _key(name):
                        continue
                    if pos is None or r["lat"] is None:
                        if mode != "any" and pos is None and r["lat"] is None:
                            pairs.append((0.0, i, j))
                        continue
                    if abs(r["lat"] - pos[0]) > 0.03 or abs(r["lon"] - pos[1]) > 0.03:
                        continue
                    d = hav(pos, (r["lat"], r["lon"]))
                    if d <= maxd:
                        pairs.append((d, i, j))
            pairs.sort()
            for d, i, j in pairs:
                if ids[i] is None and j in free:
                    ids[i] = self.rows[j]["stop_id"]
                    free.discard(j)

        report = {"release": release, "reused": 0, "renamed": [], "moved_over_500m": [], "new": [], "retired": [], "revived": []}
        by_id = {r["stop_id"]: r for r in self.rows}
        nxt = max((_num(r["stop_id"]) for r in self.rows), default=0)
        for i, (name, pos) in enumerate(cands):
            if ids[i] is None:
                nxt += 1
                sid = f"LK{nxt:05d}"
                ids[i] = sid
                r = {"stop_id": sid, "name_si": name, "lat": pos[0] if pos else None, "lon": pos[1] if pos else None,
                     "status": "active", "first_release": release, "last_release": release}
                self.rows.append(r)
                by_id[sid] = r
                report["new"].append(sid)
                continue
            r = by_id[ids[i]]
            report["reused"] += 1
            if r["status"] != "active":
                report["revived"].append(r["stop_id"])
            if r["name_si"] != name:
                report["renamed"].append([r["stop_id"], r["name_si"], name])
            if pos and r["lat"] is not None:
                d = hav(pos, (r["lat"], r["lon"]))
                if d > 500:
                    report["moved_over_500m"].append([r["stop_id"], name, round(d)])
            r.update(name_si=name, lat=pos[0] if pos else None, lon=pos[1] if pos else None,
                     status="active", last_release=release)
        for j in free:
            r = self.rows[j]
            if r["status"] == "active":
                r["status"] = "retired"
                report["retired"].append(r["stop_id"])
        return ids, report


def seed():
    if os.path.exists(REG_PATH):
        sys.exit(f"{REG_PATH} exists; refusing to overwrite (it is the permanent ID history)")
    D = json.load(open(os.path.join(WORK, "dataset_build.json")))
    rel = release_label()
    rows = [{"stop_id": s["stop_id"], "name_si": s["name_si"], "lat": s["lat"], "lon": s["lon"],
             "status": "active", "first_release": rel, "last_release": rel} for s in D["stops"]]
    Registry(rows).save()
    print(f"seeded {len(rows)} stop IDs for release {rel} -> {REG_PATH}")


if __name__ == "__main__":
    if "--seed" in sys.argv:
        seed()
    else:
        print(__doc__)
