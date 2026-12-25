#!/usr/bin/env python3
"""Decide on a suspect or suggested fix -> review/resolutions.csv

  python scripts/review_resolve.py list                                  open items
  python scripts/review_resolve.py R000012 accept --reason "matches Street View"
  python scripts/review_resolve.py R000012 accept --lat 6.9 --lon 79.86 --reason "moved a bit further"
  python scripts/review_resolve.py R000013 reject --reason "the stop is on the main road, see OSM bus stop"
  python scripts/review_resolve.py R000014 needs-info --reason "need a photo of the bus stand"

Accepted suggestions are applied by the next build (scripts/run_pipeline.sh). A later line for the same review
replaces an earlier decision. Suspects are closed with accept (fixed some other way / confirmed and handled) or
reject (not a problem); to change the data for a suspect, add a suggestion review and accept that.
"""
import argparse, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import review_lib as RL


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("review_id")
    ap.add_argument("decision", nargs="?", choices=["accept", "reject", "needs-info"])
    ap.add_argument("--reason", default="")
    ap.add_argument("--by", default=os.environ.get("REVIEW_DECIDER", "maintainer"))
    for k in ("lat", "lon", "name-si", "name-en", "name-ta", "stop-type", "same-as"):
        ap.add_argument("--" + k, default="")
    a = ap.parse_args()
    reviews = {r["review_id"]: r for r in RL.load_reviews()}
    res = RL.load_resolutions()
    if a.review_id == "list":
        for r in reviews.values():
            if r["verdict"] != "verified" and (r["review_id"] not in res or res[r["review_id"]]["status"] == "needs_info"):
                print(f'{r["review_id"]}  {r["verdict"]:8s} {r["target_type"]:10s} {r["target_id"]:16s} {r["reasons"]}  {r["note"][:60]}')
        return
    r = reviews.get(a.review_id)
    if not r:
        sys.exit(f"no review {a.review_id}")
    if r["verdict"] == "verified":
        sys.exit("verifications need no decision")
    if not a.decision:
        sys.exit("give accept, reject or needs-info")
    if (a.lat or a.lon) and not (a.lat and a.lon):
        sys.exit("give both --lat and --lon")
    status = {"accept": "accepted", "reject": "rejected", "needs-info": "needs_info"}[a.decision]
    RL.append_resolution({"review_id": a.review_id, "status": status, "decided_by": a.by, "reason": a.reason,
                          "final_lat": a.lat, "final_lon": a.lon, "final_name_si": a.name_si, "final_name_en": a.name_en,
                          "final_name_ta": a.name_ta, "final_stop_type": a.stop_type, "final_same_as": a.same_as})
    print(f"{a.review_id}: {status}" + (" - applied at the next build" if status == "accepted" and r["verdict"] == "suggest" else ""))


if __name__ == "__main__":
    main()
