#!/usr/bin/env python3
"""Sinhala name utilities: spelling normalisation, stop-type parsing, romanisation, matching keys."""
import re
import unicodedata

HAL = "්"
ZWJ = "‍"

# ---------------------------------------------------------------- normalisation of PDF spellings
NORMALISE = [
    (r"නැවතුම්පොල\b", "නැවතුම්පොළ"), (r"නැවතුම්පල\b", "නැවතුම්පොළ"), (r"නැවතුම්පළ\b", "නැවතුම්පොළ"),
    (r"බස්නැවතුම්", "බස් නැවතුම්"),
    (r"කි\.?\s*මි\.?", "කි.මී."), (r"කි\.?\s*මී\.?", "කි.මී."),
    (r"කණූව", "කණුව"),
    (r"හංදිය", "හන්දිය"),
    (r"\s*/\s*", "/"), (r"\(\s*", " ("), (r"\s*\)", ")"), (r"\s+", " "),
]


def normalise_si(s):
    s = unicodedata.normalize("NFC", s)
    for a, b in NORMALISE:
        s = re.sub(a, b, s)
    return s.strip()


# ---------------------------------------------------------------- stop type
# (suffix regex, stop_type, english suffix)
TYPES = [
    (r"(මධ්‍යම\s*)?(ප්‍රධාන\s*)?(නව\s*|නවීන\s*)?(බස්\s*)?(නැවතුම්පොළ|නැවතුම|බස් ස්ථානය)$", "bus_stand", "Bus Stand"),
    (r"(ඩිපෝ|ඩිපෝව|ඩිපෝ හන්දිය)$", "depot", "Depot"),
    (r"(දුම්රිය ස්ථානය|දුම්රිය ස්ථාන හන්දිය|ස්ටේෂම)$", "railway_station", "Railway Station"),
    (r"(හන්දිය|සන්ධිය|හංදිය|ජංෂන්)$", "junction", "Junction"),
    (r"(විශ්ව විද්‍යාලය|විශ්වවිද්‍යාලය)$", "university", "University"),
    (r"(ජාතික පාසල|මධ්‍ය මහා විද්‍යාලය|මහා විද්‍යාලය|මහාවිද්‍යාලය|විද්‍යාලය|පාසල|විදුහල|කණිෂ්ඨ විද්‍යාලය|ප්‍රාථමික විද්‍යාලය|ම\.ම\.වි\.?|ම\.වි\.?|ක\.වි\.?|පිරිවෙන|පිරිවෙණ)$", "school", "School"),
    (r"(පන්සල|විහාරය|රජමහා විහාරය|රජ මහා විහාරය|දේවාලය|කෝවිල|පල්ලිය|දේවස්ථානය|මස්ජිදය|පල්ලිවාසල|ආරාමය)$", "religious", "Temple"),
    (r"(රෝහල|ඉස්පිරිතාලය|මහ රෝහල|රෝහල හන්දිය|ඉස්පිරිතාල හන්දිය)$", "hospital", "Hospital"),
    (r"(පොලිසිය|පොලීසිය|පොලිස් ස්ථානය|පොලිස් හන්දිය)$", "police", "Police"),
    (r"(තැපැල් කන්තෝරුව|තැපෑල)$", "post_office", "Post Office"),
    (r"(හමුදා කඳවුර|කඳවුර)$", "military", "Army Camp"),
    (r"(පාලම)$", "bridge", "Bridge"),
    (r"(බෝක්කුව)$", "culvert", "Culvert"),
    (r"(වංගුව)$", "bend", "Bend"),
    (r"(කි\.මී\.\s*)?(කණුව)$", "km_post", "Post"),
    (r"(නගරය|ටවුම|ටවුන්)$", "town", "Town"),
    (r"(කම්හල|ෆැක්ටරි|ෆැක්ටරිය|කර්මාන්තශාලාව)$", "factory", "Factory"),
    (r"(වත්ත|වතුයාය)$", None, None),
    (r"(පාර)$", "road", "Road"),
    (r"(පොළ|වෙළඳපොළ)$", "market", "Market"),
    (r"(කාර්යාලය|ප්‍රා\.සභාව|ප්‍රාදේශීය සභාව|සභාව)$", "office", "Office"),
]


def parse_stop(name_si):
    """-> (core_name, stop_type, en_suffix). core_name drops the generic suffix (and any bracket)."""
    s = re.sub(r"\(.*?\)", "", name_si).strip()
    s = s.split("/")[0].strip() if "/" in s else s
    for rx, typ, en in TYPES:
        # generic words must be a separate word, except long unambiguous suffixes that are often written joined
        glued_ok = typ in ("bus_stand", "junction", "school", "km_post", "railway_station", "hospital", "police", "religious")
        m = re.search((r"\s*" if glued_ok else r"\s+") + rx, s)
        if m and typ:
            core = s[:m.start()].strip()
            if not core and typ == "km_post":
                return s, typ, en
            if core:
                return core, typ, en
    return s, "locality", None


# ---------------------------------------------------------------- romanisation
CONS = {"ක": "k", "ඛ": "kh", "ග": "g", "ඝ": "gh", "ඞ": "n", "ඟ": "ng", "ච": "ch", "ඡ": "chh", "ජ": "j",
        "ඣ": "jh", "ඤ": "ny", "ඥ": "gn", "ඦ": "nj", "ට": "t", "ඨ": "th", "ඩ": "d", "ඪ": "dh", "ණ": "n",
        "ඬ": "nd", "ත": "th", "ථ": "th", "ද": "d", "ධ": "dh", "න": "n", "ඳ": "nd", "ප": "p", "ඵ": "ph",
        "බ": "b", "භ": "bh", "ම": "m", "ඹ": "mb", "ය": "y", "ර": "r", "ල": "l", "ව": "w", "ශ": "sh",
        "ෂ": "sh", "ස": "s", "හ": "h", "ළ": "l", "ෆ": "f"}
IND = {"අ": "a", "ආ": "a", "ඇ": "e", "ඈ": "e", "ඉ": "i", "ඊ": "ee", "උ": "u", "ඌ": "oo", "ඍ": "ru",
       "එ": "e", "ඒ": "e", "ඓ": "ai", "ඔ": "o", "ඕ": "o", "ඖ": "au"}
SIGN = {"ා": "a", "ැ": "e", "ෑ": "e", "ි": "i", "ී": "ee", "ු": "u",
        "ූ": "oo", "ෘ": "ru", "ෙ": "e", "ේ": "e", "ෛ": "ai", "ො": "o",
        "ෝ": "o", "ෞ": "au", "ෟ": "u", "ෲ": "ru"}


LETTERS = {"ඩබ්ලිව්": "W", "ඉසෙඩ්": "Z", "එක්ස්": "X", "කිව්": "Q", "එෆ්": "F", "එච්": "H", "එල්": "L", "එම්": "M",
           "එන්": "N", "එස්": "S", "ආර්": "R", "අයි": "I", "වයි": "Y", "ඒ": "A", "බී": "B", "සී": "C", "ඩී": "D", "ඊ": "E",
           "ජී": "G", "ජේ": "J", "කේ": "K", "ඕ": "O", "පී": "P", "ටී": "T", "යූ": "U", "වී": "V"}
_LET_RX = re.compile("(" + "|".join(sorted(map(re.escape, LETTERS), key=len, reverse=True)) + ")")


def _letters(tok):
    """'බීඕපී' -> 'BOP', 'පී.ආර්.ඩී.ඒ.' -> 'P.R.D.A.' ; None if tok is not a pure letter-name sequence."""
    core = tok.replace(".", "")
    if not core or len(core) > 14:
        return None
    parts = _LET_RX.findall(core)
    if "".join(parts) != core or len(parts) < 2 and "." not in tok:
        return None
    if "." in tok:
        return "".join(LETTERS[p] + "." for p in parts)
    return "".join(LETTERS[p] for p in parts)


def romanise(s):
    s = re.sub(r"කි\.\s*මී\.?", " km ", s)
    # runs of single spaced letter names ('බී ඕ පී') -> one abbreviation ('BOP')
    s = re.sub(r"(?<!\S)((?:" + "|".join(sorted(map(re.escape, LETTERS), key=len, reverse=True)) + r")(?:\s+(?:"
               + "|".join(sorted(map(re.escape, LETTERS), key=len, reverse=True)) + r"))+)(?!\S)",
               lambda m: m.group(1).replace(" ", ""), s)
    toks = re.split(r"(\s+|-|/)", s)
    if any(_letters(t) for t in toks if t.strip()):
        return re.sub(r"\s+", " ", "".join((_letters(t) or _romanise(t)) if t.strip() and t not in "-/" else t for t in toks)).strip()
    return _romanise(s)


def _romanise(s):
    out = []
    chars = list(s)
    i = 0
    while i < len(chars):
        c = chars[i]
        if c in CONS:
            r = CONS[c]
            j = i + 1
            # conjuncts with ZWJ: rakaransaya / yansaya
            if j + 2 < len(chars) + 1 and chars[j:j + 2] == [HAL, ZWJ] and j + 2 < len(chars):
                r += CONS.get(chars[j + 2], "")
                j += 3
            if j < len(chars) and chars[j] == HAL:
                out.append(r); i = j + 1; continue
            if j < len(chars) and chars[j] in SIGN:
                out.append(r + SIGN[chars[j]]); i = j + 1; continue
            out.append(r + "a"); i = j; continue
        if c in IND:
            out.append(IND[c]); i += 1; continue
        if c == "ං":   # anusvara
            nxt = chars[i + 1] if i + 1 < len(chars) else " "
            out.append("n" if nxt in CONS else "ng"); i += 1; continue
        if c == "ඃ":
            out.append("h"); i += 1; continue
        if c in (ZWJ, "‌"):
            i += 1; continue
        out.append(c); i += 1
    t = "".join(out)
    t = t.replace("thth", "tth").replace("shsh", "ssh")
    t = re.sub(r"\s+", " ", t).strip()
    return " ".join(w if w == "km" else (w[:1].upper() + w[1:] if w and w[0].isalpha() else w) for w in t.split(" "))


# ---------------------------------------------------------------- matching keys
def key_si(s):
    s = re.sub(r"[‍‌\s\.\-/,()]", "", s)
    return s


def key_lat(s):
    """fold romanisation variants: th/t, dh/d, w/v, doubles, long vowels, ae/e."""
    s = s.lower()
    s = re.sub(r"[^a-z]", "", s)
    for a, b in (("th", "t"), ("dh", "d"), ("kh", "k"), ("gh", "g"), ("ph", "p"), ("bh", "b"), ("sh", "s"),
                 ("v", "w"), ("ee", "i"), ("oo", "u"), ("ae", "e"), ("aa", "a"), ("y", "i"), ("z", "s")):
        s = s.replace(a, b)
    s = re.sub(r"(.)\1+", r"\1", s)
    return s


GENERIC_EN = r"\b(university|junction|jn|jct|bus stand|bus station|bus stop|bus halt|stand|station|halt|school|maha vidyalaya|vidyalaya|college|temple|viharaya|hospital|police|post office|road|rd|town|camp|bridge|culvert|bend|post|depot|market|kovil|church|mosque|new|old|main|central)\b"


def core_en(s):
    s = s.lower()
    s = re.sub(r"\(.*?\)", " ", s)
    s = re.sub(GENERIC_EN, " ", s)
    s = re.sub(r"[^\w\s'/-]", " ", s)          # stray punctuation left by abbreviations ("Jn.")
    s = re.sub(r"(^|\s)[-/'](\s|$)", " ", s)
    return re.sub(r"\s+", " ", s).strip()


# ---------------------------------------------------------------- matching names against map labels
# NTC abbreviations (Sinhala), expanded before romanising
SI_ABBR = {
    "ප්‍රා:ලේ": "ප්‍රාදේශීය ලේකම්",      # Divisional Secretariat (DS)
    "ප්‍රා:ස": "ප්‍රාදේශීය සභා",          # Pradeshiya Sabha (PS)
    "ගො:ජ:සේ": "ගොවිජන සේවා",          # Agrarian Services
    "රජ:ම": "රජමහා",
    "රා:දැව": "රාජ්‍ය දැව",
}


def expand_abbr_si(s):
    s = s.replace("\u200d", "\u200d")
    for a, b in SI_ABBR.items():
        s = s.replace(a, b).replace(a.replace("\u200d", ""), b)
    return s


# words that mean the same thing in NTC romanisation and in English map labels -> one token
_SYN = [
    (r"prad[ea]sh[ei]+ya lekam(a|e)?( karyalaya| office)?|divisional secretar(iat|y)( office)?|pra ?le( office| karyalaya)?|d\.? ?s\.?( office)?", " ds "),
    (r"prad[ea]sh[ei]+ya sabha(wa|we)?|p\.? ?s\.?( office)?", " ps "),
    (r"govijana sewa?( karyalaya| office)?|agrarian( service(s)?)?( cent(er|re)| office)?|go ja se", " agrarian "),
    (r"maha vidyalaya|vidyalaya|vidyalayam|pasala|paasala|school|college|m\.? ?v\.?", " school "),
    (r"karyalaya|kaaryalaya|office", " office "),
    (r"handiya|handhiya|hantiya|hanthiya|junction|jn|jct", " junction "),
    (r"viharaya|vihara|pansala|temple|kovil|devalaya|aramaya|raja ?maha", " temple "),
    (r"rohala|hospital", " hospital "),
    (r"polisiya|police( station)?", " police "),
    (r"pola|market", " market "),
    (r"palama|bridge", " bridge "),
    (r"kanuwa|kanua|post", " post "),
    (r"depo|depot", " depot "),
    (r"bus stand|bus station|bus stop|bus halt|halt|stop|bus", " "),
]
TYPE_TOKENS = {"ds", "ps", "agrarian", "school", "office", "junction", "temple", "hospital", "police", "market", "bridge",
               "post", "depot"}
INSTITUTION = {"ds", "ps", "agrarian", "office", "hospital", "police", "depot", "school"}


def match_key(s):
    """(base, types) for comparing a stop name with a map label: base = folded letters of the non-type words,
    types = set of type words (school, office, ds, junction ...). 'Maha Lewaya Office' and 'Mahalewaya Karyalaya' agree."""
    s = " " + re.sub(r"[^a-z0-9\s]", " ", s.lower().replace(":", " ")) + " "
    for rx, rep in _SYN:
        s = re.sub(r"(?<![a-z])(" + rx + r")(?![a-z])", rep, s)
    toks = s.split()
    types = {t for t in toks if t in TYPE_TOKENS}
    base = key_lat("".join(t for t in toks if t not in TYPE_TOKENS and not t.isdigit()))
    nums = "".join(t for t in toks if t.isdigit())
    return base + nums, types


def names_match(a, b, min_ratio=None):
    """score 0-100 for two (base, types) keys; 0 when the type words say they are different kinds of place."""
    from rapidfuzz import fuzz
    (ba, ta), (bb, tb) = a, b
    if len(ba) < 4 or len(bb) < 4:
        return 0
    if ta and tb and not (ta & tb):
        return 0
    if bool(ta) != bool(tb) and ((ta | tb) & INSTITUTION):
        return 0                       # "Hambantota DS Office" is not the town "Hambantota"
    if (ta ^ tb) & {"ds", "ps", "agrarian"}:
        return 0
    sc = 100 if ba == bb else fuzz.ratio(ba, bb)
    if min_ratio is None:   # one letter in ten may differ (Sippikulama / Sippukulama); short names must be closer
        min_ratio = 90 if min(len(ba), len(bb)) >= 8 else 94
    return sc if sc >= min_ratio else 0


if __name__ == "__main__":
    import sys
    for a in sys.argv[1:]:
        n = normalise_si(a)
        print(n, parse_stop(n), romanise(n), key_lat(romanise(parse_stop(n)[0])))
