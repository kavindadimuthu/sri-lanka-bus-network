#!/usr/bin/env python3
"""Extract every page of the NTC 'Normal Fares' PDF into raw (still Thibus-encoded) records.

Output: work/pages_raw.json  -> list of {page, code, title_enc, via_enc, rows:[{stage, fare, name_enc, side}]}

The PDF simulates bold by drawing each glyph 2-4 times with a ~0.2pt offset; those copies are
removed by position. Character order is kept as in the content stream (= the typed order).
"""
import json, os, re, sys
import pdfplumber

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("NTC_PDF", os.path.expanduser("~/Downloads/Normal Fares (Effect from 2026-07-06).pdf"))
OUT = os.path.join(ROOT, "work", "pages_raw.json")
os.makedirs(os.path.dirname(OUT), exist_ok=True)


def dedupe(chars):
    """drop fake-bold copies: same glyph drawn again within 0.9pt of an already kept copy."""
    out, seen = [], {}
    for c in chars:
        if not c["text"].strip():
            out.append(c)
            continue
        lst = seen.setdefault(c["text"], [])
        if any(abs(x - c["x0"]) < 0.9 and abs(t - c["top"]) < 0.9 for x, t in lst):
            continue
        lst.append((c["x0"], c["top"]))
        out.append(c)
    # whitespace chars: drop those that duplicate a kept space position
    res, sp = [], []
    for c in out:
        if not c["text"].strip():
            if any(abs(x - c["x0"]) < 0.9 and abs(t - c["top"]) < 0.9 for x, t in sp):
                continue
            sp.append((c["x0"], c["top"]))
        res.append(c)
    return res


def tokens(chars, gap=2.0):
    """split x-sorted chars into tokens at gaps > gap pt."""
    cs = sorted([c for c in chars if c["text"].strip()], key=lambda c: c["x0"])
    toks = []
    for c in cs:
        if toks and c["x0"] - toks[-1]["x1"] <= gap:
            toks[-1]["text"] += c["text"]; toks[-1]["x1"] = c["x1"]
        else:
            toks.append({"text": c["text"], "x0": c["x0"], "x1": c["x1"]})
    return toks


def text_of(chars):
    s = "".join(c["text"] for c in chars)
    return re.sub(r"\s+", " ", s).strip()


def lines(chars, tol=2.5):
    """group chars into lines by 'bottom' (baseline-ish), keep stream order within a line."""
    groups = []
    for c in chars:
        for g in groups:
            if abs(g["y"] - c["bottom"]) <= tol:
                g["chars"].append(c)
                break
        else:
            groups.append({"y": c["bottom"], "chars": [c]})
    return sorted(groups, key=lambda g: g["y"])


def main():
    pdf = pdfplumber.open(PDF)
    pages = []
    for pno, page in enumerate(pdf.pages, 1):
        chars = dedupe(page.chars)
        W = page.width
        # ---- header: the line containing ':' followed by the route code (Helvetica digits)
        code = title = via = None
        lns = lines(chars)
        for i, g in enumerate(lns[:8]):
            t = text_of(g["chars"])
            if "à‘æ" in t and ":" in t:
                colon_x = max(c["x0"] for c in g["chars"] if c["text"] == ":")
                after = [c for c in g["chars"] if c["x0"] > colon_x]
                code = "".join(c["text"] for c in sorted(after, key=lambda c: c["x0"])
                               if "Helvetica" in c["fontname"] and c["text"].strip())
                title = text_of([c for c in after if "Thibus" in c["fontname"]])
                if i + 1 < len(lns):
                    via = text_of(lns[i + 1]["chars"])
                break
        # ---- table rows: a line with an integer stage + a decimal fare
        rows = []
        for g in lns:
            for side, (lo, hi) in (("L", (0, W / 2)), ("R", (W / 2, W))):
                cs = [c for c in g["chars"] if lo <= c["x0"] < hi]
                helv = [c for c in cs if "Helvetica" in c["fontname"]]
                thib = [c for c in cs if "Thibus" in c["fontname"]]
                tk = tokens(helv)
                if len(tk) < 2 or not re.fullmatch(r"\d{1,3}", tk[0]["text"]) or not re.fullmatch(r"\d{1,3}(?:,\d{3})*\.\d{2}", tk[1]["text"]):
                    continue
                m = (None, tk[0]["text"], tk[1]["text"])
                fare_x1 = tk[1]["x1"]
                stage_x = tk[0]["x0"]
                name_chars = [c for c in thib if c["x0"] >= fare_x1 - 1]
                name_helv = [c for c in helv if c["x0"] > fare_x1 + 2 and c["text"].strip()]
                rows.append({"stage": int(m[1]), "fare": float(m[2].replace(",", "")), "side": side,
                             "y": round(g["y"], 1), "stage_x": round(stage_x, 1),
                             "name_chars": [(c["text"], round(c["x0"], 1), c["fontname"].split("+")[-1])
                                            for c in name_chars + name_helv]})
        # Helvetica digits that sit inside names: rebuild name as x-ordered runs but keep Thibus stream order
        for r in rows:
            th = [t for t in r["name_chars"] if "Thibus" in t[2]]
            hv = [t for t in r["name_chars"] if "Helvetica" in t[2]]
            if not hv:
                r["name_enc"] = re.sub(r"\s+", " ", "".join(t[0] for t in th)).strip()
            else:
                # insert helvetica runs at their x position relative to thibus chars
                seq = []
                for t in th:
                    seq.append(t)
                for t in hv:
                    # position: after the last thibus char whose x <= t.x
                    idx = 0
                    for k, s in enumerate(seq):
                        if s[1] <= t[1]:
                            idx = k + 1
                    seq.insert(idx, (t[0], t[1], "HELV"))
                out = ""
                prev_font = None
                for t in seq:
                    f = "H" if t[2] == "HELV" else "T"
                    if prev_font and f != prev_font and not out.endswith(" "):
                        out += "\x01"   # font switch marker
                    out += t[0]
                    prev_font = f
                r["name_enc"] = re.sub(r" +", " ", out).strip()
            del r["name_chars"]
        pages.append({"page": pno, "code": code, "title_enc": title, "via_enc": via, "rows": rows})
        if pno % 100 == 0:
            print("page", pno, file=sys.stderr)
    json.dump(pages, open(OUT, "w"), ensure_ascii=False)
    print("pages", len(pages), "rows", sum(len(p["rows"]) for p in pages))


if __name__ == "__main__":
    main()
