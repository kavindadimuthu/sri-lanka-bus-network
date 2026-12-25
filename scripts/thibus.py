#!/usr/bin/env python3
"""Thibus (legacy Sinhala ASCII-mapped font, as used in NTC fare tables) -> Unicode Sinhala.

The glyph table was built by rendering every glyph of Thibus16STru and reading it, then checked
against hand-read names (route 122) and Tesseract OCR of the PDF pages (see scripts/verify_decoder.py).

Thibus stores text in *visual* order: the prefix vowel sign (kombuva, 'µ') is typed before its
consonant, and rakaransaya / yansaya may be typed after a vowel sign. decode() rebuilds Unicode
logical order.
"""
import re
import unicodedata

HAL = "්"
ZWJ = "‍"
RAKAR = HAL + ZWJ + "ර"
YANS = HAL + ZWJ + "ය"

# multi-glyph sequences (checked before single glyphs, longest first)
SEQ = {
    "÷À": ("C", "ද"), "÷¸": ("C", "දු"), "÷¼": ("C", "දු"), "÷º": ("C", "ද" + RAKAR),
    "úÀ": ("C", "ඳ"), "ú¸": ("C", "ඳු"), "ú¼": ("C", "ඳු"),
    "ïÀ": ("C", "ඥ"), "îÀ": ("C", "ඤ"),
    "Ø`": ("C", "රු"), "Ø|": ("C", "රූ"),
}

# single glyphs: kind C=consonant (possibly with an inherent sign), V=independent vowel,
# S=dependent sign, J=conjunct (rakaransaya/yansaya), K=kombuva, N=anusvara
SINGLE = {
    # consonants
    "æ": ("C", "ක"), "ç": ("C", "ඛ"), "è": ("C", "ග"), "é": ("C", "ඝ"), "ê": ("C", "ඟ"),
    "ë": ("C", "ච"), "í": ("C", "ජ"), "î": ("C", "ඤ"), "ï": ("C", "ඥ"),
    "ð": ("C", "ට"), "ñ": ("C", "ඨ"), "ò": ("C", "ඩ"), "ó": ("C", "ණ"), "ô": ("C", "ඬ"),
    "õ": ("C", "ත"), "ö": ("C", "ථ"), "÷": ("C", "ද"), "ø": ("C", "ධ"), "ù": ("C", "න"), "ú": ("C", "ඳ"),
    "û": ("C", "ප"), "ý": ("C", "බ"), "þ": ("C", "භ"), "´": ("C", "ම"), "Ö": ("C", "ඹ"),
    "×": ("C", "ය"), "Ø": ("C", "ර"), "Ù": ("C", "ල"), "<": ("C", "ව"),
    "Á": ("C", "ශ"), "Â": ("C", "ෂ"), "&": ("C", "ස"), "{": ("C", "හ"), "}": ("C", "ළ"), "\\": ("C", "ෆ"),
    # consonant + sign ligatures
    ">": ("C", "ට්"), "®": ("C", "ටි"), "¯": ("C", "ටී"),
    "±": ("C", "ඩි"), "²": ("C", "ඩී"), "³": ("C", "ඩ්"),
    "½": ("C", "ධි"), "¾": ("C", "ධී"),
    "Ã": ("C", "බි"), "Ä": ("C", "බී"), "Å": ("C", "බ්"),
    "Æ": ("C", "මි"), "Ç": ("C", "මී"), "È": ("C", "ම්"),
    "É": ("C", "ඹි"), "¡": ("V", "ඕ"), "Ë": ("C", "ඹ්"),
    "¥": ("C", "චි"), "¦": ("C", "චී"), "§": ("C", "ච්"),
    "¬": ("C", "ජි"), "¶": ("C", "ජී"), "Ê": ("C", "ජ්"),
    "Ì": ("C", "ර්"), "Í": ("C", "රි"), "Î": ("C", "රී"), "~": ("C", "රු"), "’": ("C", "රැ"),
    "Ï": ("C", "ලු"), "Ð": ("C", "ලූ"), "_": ("C", "ළු"),
    "Ñ": ("C", "වි"), "Ò": ("C", "වී"), "Ó": ("C", "ව්"),
    "^": ("C", "ඬි"),
    # independent vowels
    "à": ("V", "අ"), "á": ("V", "ඉ"), "ã": ("V", "උ"), "ä": ("V", "එ"), "å": ("V", "ඔ"), "â": ("V", "ඍ"),
    # dependent signs
    "$": ("S", "ා"), "`": ("S", "ැ"), "|": ("S", "ෑ"), "Ú": ("S", "ි"), "Û": ("S", "ී"),
    "Ô": ("S", "ු"), "Ý": ("S", "ු"), "Õ": ("S", "ූ"), "Þ": ("S", "ූ"),
    "¸": ("S", "ු"), "¼": ("S", "ු"),
    "ß": ("S", HAL), "#": ("S", "ෘ"), "[": ("S", "ෟ"),
    "]": ("J", YANS), "Ü": ("J", RAKAR), "º": ("J", RAKAR),
    "µ": ("K", ""), "‘": ("N", "ං"),
    "À": ("X", ""),   # lower half of ද/ඳ/ඥ/ඤ when it was not caught by SEQ
}

VOWEL_COMBINE = {("අ", "ා"): "ආ", ("අ", "ැ"): "ඇ", ("අ", "ෑ"): "ඈ",
                 ("උ", "ෟ"): "ඌ", ("එ", HAL): "ඒ", ("ඔ", "ෟ"): "ඖ", ("ඔ", HAL): "ඕ",
                 ("ඉ", "ෟ"): "ඊ"}

SIGNS = set("ාැෑිීුූෘෟ" + HAL)


def tokenize(s):
    out, i = [], 0
    while i < len(s):
        two = s[i:i + 2]
        if two in SEQ:
            out.append(SEQ[two]); i += 2; continue
        ch = s[i]
        if ch in SINGLE:
            out.append(SINGLE[ch])
        else:
            out.append(("O", ch))   # latin, digits, punctuation, space
        i += 1
    return out


def _flush(syl, out):
    if syl is None:
        return
    base, kombu, conj, signs = syl["base"], syl["kombu"], syl["conj"], syl["signs"]
    cons, inherent = base[0], base[1:]
    if inherent.startswith(HAL + ZWJ):
        conj = [inherent[:3]] + conj
        inherent = inherent[3:]
    allsig = list(inherent) + signs
    if kombu:
        has_aa = "ා" in allsig
        has_hal = HAL in allsig
        has_au = "ෟ" in allsig
        for s in ("ා", HAL, "ෟ"):
            while s in allsig:
                allsig.remove(s)
        if kombu >= 2:
            v = "ෛ"            # ෛ
        elif has_au:
            v = "ෞ"            # ෞ
        elif has_aa and has_hal:
            v = "ෝ"            # ෝ
        elif has_aa:
            v = "ො"            # ො
        elif has_hal:
            v = "ේ"            # ේ
        else:
            v = "ෙ"            # ෙ
        allsig = [v] + allsig
    out.append(cons + "".join(conj) + "".join(allsig))


def decode(s):
    s = s.replace("\x01", "")
    toks = tokenize(s)
    out, syl, kombu, vowel = [], None, 0, None
    for kind, u in toks:
        if kind == "K":
            _flush(syl, out); syl = None
            kombu += 1
        elif kind == "C":
            _flush(syl, out)
            syl = {"base": u, "kombu": kombu, "conj": [], "signs": []}
            kombu = 0
        elif kind == "J":
            if syl is not None:
                syl["conj"].append(u)
            else:
                out.append(u)
        elif kind == "S":
            if syl is not None:
                syl["signs"].append(u)
            elif out and (out[-1][-1], u) in VOWEL_COMBINE:
                out[-1] = out[-1][:-1] + VOWEL_COMBINE[(out[-1][-1], u)]
            else:
                out.append(u)
        elif kind == "V":
            _flush(syl, out); syl = None
            out.append(u)
        elif kind == "N":
            if syl is not None:
                syl["signs"].append(u)
            else:
                out.append(u)
        elif kind == "X":
            continue
        else:  # other
            _flush(syl, out); syl = None
            if kombu:   # stray kombuva before a non-consonant: keep as sign
                out.append("ෙ" * kombu); kombu = 0
            out.append(u)
    _flush(syl, out)
    t = "".join(out)
    t = t.replace("ෙෙ", "ෛ")
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"\s*([/,\-])\s*", lambda m: m.group(1) if m.group(1) != "-" else " - ", t) if " - " in t else re.sub(r"\s*/\s*", "/", t)
    t = re.sub(r"\(\s*", "(", re.sub(r"\s*\)", ")", t))
    return unicodedata.normalize("NFC", t)


if __name__ == "__main__":
    import sys
    for a in sys.argv[1:]:
        print(decode(a))
