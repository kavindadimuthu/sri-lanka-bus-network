#!/usr/bin/env python3
"""Independent check of the Thibus decoder: OCR every page with Tesseract (Sinhala) and compare
each decoded stop name with the OCR text of the same table cell.

Outputs work/ocr_check.json (per row similarity) and prints per-glyph mean similarity so that a
wrong glyph mapping shows up as a glyph whose names score unusually low.
"""
import json, os, sys, subprocess, re, collections, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from thibus import decode
from rapidfuzz import fuzz

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF = os.environ.get("NTC_PDF", os.path.expanduser("~/Downloads/Normal Fares (Effect from 2026-07-06).pdf"))
IMG = os.path.join(ROOT, "work", "ocr")
os.makedirs(IMG, exist_ok=True)
DPI = 250
S = DPI / 72.0


def ocr_page(pno):
    png = os.path.join(IMG, f"p{pno:04d}.png")
    tsv = os.path.join(IMG, f"p{pno:04d}.tsv")
    if not os.path.exists(tsv):
        if not os.path.exists(png):
            subprocess.run(["pdftoppm", "-r", str(DPI), "-f", str(pno), "-l", str(pno), "-png", "-singlefile",
                            PDF, png[:-4]], check=True)
        subprocess.run(["tesseract", png, tsv[:-4], "-l", "sin", "--psm", "6", "tsv"],
                       check=True, capture_output=True)
        os.remove(png)
    words = []
    with open(tsv, encoding="utf-8") as f:
        next(f)
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) < 12 or not p[11].strip():
                continue
            l, t, w, h = map(int, p[6:10])
            words.append((l / S, (t + h) / S, (l + w) / S, p[11]))
    return pno, words


def norm(s):
    s = re.sub(r"[‍‌]", "", s)
    return re.sub(r"[\s\.\-/,()0-9A-Za-z]", "", s)


def main():
    pages = json.load(open(os.path.join(ROOT, "work", "pages_raw.json")))
    todo = [p["page"] for p in pages]
    words = {}
    with cf.ProcessPoolExecutor(max_workers=14) as ex:
        for pno, w in ex.map(ocr_page, todo, chunksize=4):
            words[pno] = w
    out = []
    glyph_scores = collections.defaultdict(list)
    for p in pages:
        W = 595.22
        for r in p["rows"]:
            lo, hi = (0, W / 2) if r["side"] == "L" else (W / 2, W)
            # name cell: right part of the half, at row baseline (ocr word bottom within ~5pt)
            cell = [wd for wd in words[p["page"]] if lo + 95 <= wd[0] < hi and abs(wd[1] - r["y"]) < 5.5]
            cell.sort(key=lambda w: w[0])
            ocr = " ".join(w[3] for w in cell)
            dec = decode(r["name_enc"])
            a, b = norm(dec), norm(ocr)
            sim = fuzz.ratio(a, b) if a and b else 0
            out.append({"page": p["page"], "stage": r["stage"], "side": r["side"], "enc": r["name_enc"],
                        "dec": dec, "ocr": ocr, "sim": sim})
            for g in set(r["name_enc"]):
                glyph_scores[g].append(sim)
    json.dump(out, open(os.path.join(ROOT, "work", "ocr_check.json"), "w"), ensure_ascii=False)
    sims = [o["sim"] for o in out]
    print("rows", len(out), "mean sim", round(sum(sims) / len(sims), 1),
          "sim>=80:", sum(s >= 80 for s in sims), "sim<50:", sum(s < 50 for s in sims))
    print("glyph  n  mean")
    for g, v in sorted(glyph_scores.items(), key=lambda kv: sum(kv[1]) / len(kv[1])):
        print(repr(g), len(v), round(sum(v) / len(v), 1))


if __name__ == "__main__":
    main()
