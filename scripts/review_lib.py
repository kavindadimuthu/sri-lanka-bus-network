#!/usr/bin/env python3
"""Manual review records: format, loading, status rules. Used by the review server, the build and the docs.

review/reviews.csv      append-only: one line per verdict, never edited (written by review_server.py)
review/resolutions.csv  one line per decision on a suspect/suggestion (written by review_resolve.py)
review/sample_<version>.csv  the fixed random sample used to measure accuracy

Verdicts
  verified   the reviewer checked the target and it is right (stores a snapshot of what was seen)
  suspect    looks wrong, correct value unknown (reason codes + note) -> investigated at the next release
  suggest    a proposed fix (new position / names / type / same stop as / separate place) -> applied only once a
             resolution accepts it

Targets: stop (LKnnnnn), route_stop (route_id|stage), route (route_id).
Set REVIEW_DIR to use another folder (tests).
"""
import csv, datetime, os, threading
from common import ROOT, hav

REVIEW_DIR = os.environ.get("REVIEW_DIR") or os.path.join(ROOT, "review")
REVIEWS = os.path.join(REVIEW_DIR, "reviews.csv")
RESOLUTIONS = os.path.join(REVIEW_DIR, "resolutions.csv")

REVIEW_FIELDS = [
    "review_id", "created_utc", "reviewer", "dataset_version", "target_type", "target_id", "verdict", "reasons", "note",
    "sug_lat", "sug_lon", "sug_name_si", "sug_name_en", "sug_name_ta", "sug_stop_type", "sug_same_as", "sug_separate",
    "sample", "snap_lat", "snap_lon", "snap_name_si", "snap_name_en", "snap_stop_type", "snap_stop_id"]
RESOLUTION_FIELDS = ["review_id", "status", "decided_by", "decided_utc", "reason",
                     "final_lat", "final_lon", "final_name_si", "final_name_en", "final_name_ta", "final_stop_type", "final_same_as"]
VERDICTS = {"verified", "suspect", "suggest"}
TARGETS = {"stop", "route_stop", "route"}
STATUSES = {"accepted", "rejected", "needs_info"}
REASONS = {
    "wrong_position": "wrong position", "wrong_side": "wrong side of the road", "wrong_town": "wrong town / area",
    "wrong_order": "wrong order on the route", "duplicate": "duplicate of another stop",
    "merged_different_places": "two different places merged", "wrong_name_si": "wrong Sinhala name",
    "wrong_name_en": "wrong English name", "wrong_name_ta": "wrong Tamil name", "wrong_type": "wrong stop type",
    "wrong_road": "route takes the wrong road", "not_exist": "stop does not exist", "missing_stop": "a stop is missing",
    "other": "other"}
STALE_M = 25.0
_lock = threading.Lock()


def now():
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _read(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def load_reviews():
    return _read(REVIEWS)


def load_resolutions():
    return {r["review_id"]: r for r in _read(RESOLUTIONS)}   # last line per review wins


def _append(path, fields, row):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    new = not os.path.exists(path)
    with open(path, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        if new:
            w.writeheader()
        w.writerow({k: ("" if row.get(k) is None else row.get(k)) for k in fields})
        f.flush()
        os.fsync(f.fileno())


def append_review(row):
    """validate + append; returns the stored row (with review_id). Raises ValueError on bad input."""
    if row.get("verdict") not in VERDICTS:
        raise ValueError("verdict must be one of " + ", ".join(sorted(VERDICTS)))
    if row.get("target_type") not in TARGETS:
        raise ValueError("target_type must be one of " + ", ".join(sorted(TARGETS)))
    if not row.get("target_id"):
        raise ValueError("target_id missing")
    bad = [r for r in (row.get("reasons") or "").split(";") if r and r not in REASONS]
    if bad:
        raise ValueError("unknown reason codes: " + ", ".join(bad))
    if row["verdict"] == "suggest" and not any(row.get(k) for k in (
            "sug_lat", "sug_name_si", "sug_name_en", "sug_name_ta", "sug_stop_type", "sug_same_as", "sug_separate")):
        raise ValueError("a suggestion needs at least one suggested value")
    for k in ("sug_lat", "sug_lon", "snap_lat", "snap_lon"):
        if row.get(k) not in (None, ""):
            v = float(row[k])
            if not (5.5 < v < 10.0 if "lat" in k else 79.3 < v < 82.2):
                raise ValueError(f"{k} outside Sri Lanka")
            row[k] = f"{v:.6f}"
    for k in REVIEW_FIELDS:
        v = row.get(k)
        if isinstance(v, str) and len(v) > 2000:
            raise ValueError(f"{k} too long")
    with _lock:
        n = len(load_reviews())
        row = {**row, "review_id": f"R{n + 1:06d}", "created_utc": now()}
        _append(REVIEWS, REVIEW_FIELDS, row)
    return row


def append_resolution(row):
    if row.get("status") not in STATUSES:
        raise ValueError("status must be one of " + ", ".join(sorted(STATUSES)))
    with _lock:
        _append(RESOLUTIONS, RESOLUTION_FIELDS, {**row, "decided_utc": now()})


def accepted_fixes(reviews=None, resolutions=None):
    """suggestions with an 'accepted' resolution, final_* values overriding the suggestion; oldest first"""
    reviews = load_reviews() if reviews is None else reviews
    resolutions = load_resolutions() if resolutions is None else resolutions
    out = []
    for r in reviews:
        res = resolutions.get(r["review_id"])
        if r["verdict"] != "suggest" or not res or res["status"] != "accepted":
            continue
        fx = dict(r)
        for k in ("lat", "lon", "name_si", "name_en", "name_ta", "stop_type", "same_as"):
            if res.get("final_" + k):
                fx["sug_" + k] = res["final_" + k]
        out.append(fx)
    return out


def target_status(reviews, resolutions, current):
    """status per target id.

    current: target_id -> {"lat","lon","name_si"} as built now (for the stale rule)
    returns target_id -> {"review_status", "last_reviewed", "n_reviews", "stale": [review_ids]}
      corrected  an accepted fix was applied
      suspect    an open suspect or a suggestion without a decision (or needs_info)
      verified   a verification that still matches the data (within 25 m, same Sinhala name)
      auto       none of the above
    """
    by = {}
    for r in reviews:
        by.setdefault(r["target_id"], []).append(r)
    out = {}
    for tid, rs in by.items():
        cur = current.get(tid)
        last = max(r["created_utc"] for r in rs)
        verified, open_, corrected, stale = False, False, False, []
        latest_verify = None
        for r in sorted(rs, key=lambda r: r["created_utc"]):
            res = resolutions.get(r["review_id"])
            if r["verdict"] == "verified":
                ok = True
                if cur and r.get("snap_lat") and cur.get("lat") is not None:
                    if hav((float(r["snap_lat"]), float(r["snap_lon"])), (cur["lat"], cur["lon"])) > STALE_M:
                        ok = False
                if cur and r.get("snap_name_si") and cur.get("name_si") and r["snap_name_si"] != cur["name_si"]:
                    ok = False
                if ok:
                    latest_verify = r["created_utc"]
                else:
                    stale.append(r["review_id"])
            elif r["verdict"] == "suggest" and res and res["status"] == "accepted":
                corrected = True
            elif not res or res["status"] == "needs_info":
                open_ = True
        # an open issue raised after the last verification wins; a verification after it closes it for display
        status = "auto"
        if corrected:
            status = "corrected"
        if latest_verify:
            status = "verified"
        if open_:
            last_open = max(r["created_utc"] for r in rs if r["verdict"] != "verified"
                            and (not resolutions.get(r["review_id"]) or resolutions[r["review_id"]]["status"] == "needs_info"))
            if not latest_verify or last_open > latest_verify:
                status = "suspect"
        out[tid] = {"review_status": status, "last_reviewed": last[:10], "n_reviews": len(rs), "stale": stale}
    return out
