#!/usr/bin/env python3
"""Stage 1b: pages -> routes.  work/pages_raw.json -> work/routes_merged.json

1. Route code: the PDF draws the route number in the Thibus font, so extract_pdf.py leaves `code` empty and the
   number sits at the start of `title_enc` ("001-001/245 <encoded title>"). It is split off here. A code with
   brackets (pages 800-801: "314/580(I)/042") does not fit the main pattern and falls back to the first token.
2. Long routes continue over several pages: a page with the same code whose stages do not restart at 0 is
   appended to the previous page's route.
3. Title and via are decoded from Thibus to Unicode Sinhala; rows are sorted by stage.

Output: list of {code, pages, title, via, rows:[{stage, fare, name_enc, side}]}  (630 routes for 2026-07-06)
"""
import collections, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import WORK
from thibus import decode

CODE_RX = re.compile(r"^\s*([0-9][0-9A-Za-z/\-\. ]*?)\s+(?=[^0-9A-Za-z/\-\. ])(.*)$")


def split_code(p):
    if p.get("code"):
        p["code_rule"] = "header"
        return
    t = p["title_enc"] or ""
    m = CODE_RX.match(t)
    if m:
        p["code"], p["title_enc"] = re.sub(r"\s+", "", m.group(1)).rstrip("."), m.group(2)
        p["code_rule"] = "title_pattern"
        return
    m = re.match(r"^\s*(\S+)\s+(.*)$", t)
    if not m:
        sys.exit(f"page {p['page']}: no route code in title {t!r}")
    p["code"], p["title_enc"] = m.group(1), m.group(2)
    p["code_rule"] = "title_first_token"


def main():
    pages = json.load(open(os.path.join(WORK, "pages_raw.json")))
    for p in pages:
        split_code(p)
    routes = []
    for p in pages:
        if routes and routes[-1]["code"] == p["code"] and (not p["rows"] or min(r["stage"] for r in p["rows"]) > 0):
            routes[-1]["pages"].append(p["page"])
            routes[-1]["rows"] += p["rows"]
        else:
            routes.append({"code": p["code"], "code_rule": p["code_rule"], "pages": [p["page"]], "title": decode(p["title_enc"] or ""),
                           "via": decode(p["via_enc"] or ""), "rows": list(p["rows"])})
    for r in routes:
        r["rows"].sort(key=lambda x: x["stage"])
    rep = [k for k, v in collections.Counter(r["code"] for r in routes).items() if v > 1]
    if rep:
        print("warning: route codes appearing more than once:", rep, file=sys.stderr)
    json.dump(routes, open(os.path.join(WORK, "routes_merged.json"), "w"), ensure_ascii=False)
    print(f"routes {len(routes)}  route-stop rows {sum(len(r['rows']) for r in routes)}")


if __name__ == "__main__":
    main()
