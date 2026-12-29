"""Extrait le texte arabe EXACT des PDF de l'Imprimerie Officielle (IORT), sans OCR.

Ces PDF utilisent des polices à encodage privé : un copier-coller donne du texte illisible. Mais chaque glyphe
porte un nom (« tehmarbutafinal », « yehmedial »…) : on décode donc lettre par lettre, puis on remet les
lettres dans l'ordre de lecture grâce à leur position. Le filigrane (texte incliné) est ignoré.

    python extraire_pdf_iort_ar.py fichier.pdf sortie.json
Sortie : [{"page": 1, "lines": [{"y":…, "size":…, "x0":…, "x1":…, "text": "…"}, …]}, …]
"""
import io
import json
import re
import sys
import unicodedata
import warnings

warnings.filterwarnings("ignore")
import pymupdf  # noqa: E402
from fontTools.agl import toUnicode  # noqa: E402
from fontTools.cffLib import CFFFontSet  # noqa: E402
from fontTools.ttLib.standardGlyphOrder import standardGlyphOrder  # noqa: E402

LETTERS = {
    "arabicalef": "ا", "alef": "ا", "beh": "ب", "teh": "ت", "theh": "ث", "jeem": "ج", "hah": "ح", "khah": "خ",
    "dal": "د", "thal": "ذ", "reh": "ر", "zain": "ز", "seen": "س", "sheen": "ش", "sad": "ص", "dad": "ض",
    "tah": "ط", "zah": "ظ", "ain": "ع", "ghain": "غ", "feh": "ف", "qaf": "ق", "arabickaf": "ك", "kaf": "ك",
    "lam": "ل", "meem": "م", "noon": "ن", "heh": "ه", "waw": "و", "yeh": "ي", "alefmaksura": "ى",
    "tehmarbuta": "ة", "hamza": "ء", "alefwithhamzaabove": "أ", "alefwithhamzabelow": "إ",
    "alefwithmaddaabove": "آ", "wawwithhamzaabove": "ؤ", "yehwithhamzaabove": "ئ",
    "lamwithalef": "لا", "lamwithalefhamzaabove": "لأ", "lamwithalefhamzabelow": "لإ",
    "lamwithalefmaddaabove": "لآ", "arabiccomma": "،", "arabicsemicolon": "؛", "arabicquestionmark": "؟",
    "tatweel": "",
    "zerowidthnobreakspace": "ج",  # « ج » final, mal nommé dans la police (vérifié sur les pages : نتائج، إنتاج…)
}
MARKS = {"shadda": "ّ", "fatha": "َ", "kasra": "ِ", "damma": "ُ", "sukun": "ْ",
         "fathatan": "ً", "kasratan": "ٍ", "dammatan": "ٌ",
         "shaddawithfatha": "َّ", "shaddawithdamma": "ُّ", "shaddawithkasra": "ِّ",
         "shaddawithfathatan": "ًّ", "shaddawithdammatan": "ٌّ", "shaddawithkasratan": "ٍّ"}
SUFFIX = re.compile(r"(isolatedd|isolatedlow|isolated|initial|medial|final|low)$")


JOINED = re.compile(r"(medial|final)$")   # forme liée à la lettre précédente
OPENS = re.compile(r"(initial|medial)$")  # forme qui attend une lettre à sa suite


def glyph_text(name):
    """Nom de glyphe -> (texte, est_un_signe). None si inconnu."""
    if name in LETTERS:
        return LETTERS[name], False
    base = SUFFIX.sub("", name)
    if base in LETTERS:
        return LETTERS[base], False
    if base in MARKS:
        return MARKS[base], True
    m = re.fullmatch(r"g(\d+)", name)
    if m:  # police latine sans noms : ordre standard TrueType (3 = espace, 19-28 = chiffres, 36 = A, 68 = a)
        n = int(m.group(1))
        n = n + 1 if n >= 172 else n  # ces polices n'ont pas d'espace insécable
        return (toUnicode(standardGlyphOrder[n]), False) if 3 <= n < len(standardGlyphOrder) else (None, False)
    m = re.fullmatch(r"uni([0-9A-F]{4})", name)
    if m:
        return unicodedata.normalize("NFKC", chr(int(m.group(1), 16))), False
    t = toUnicode(name)
    return (unicodedata.normalize("NFKC", t), False) if t else (None, False)


def load_charsets(doc):
    """[{nom de police: [liste des glyphes, …]}] pour chaque page.

    Page par page : le même nom (« TT407o00 ») peut désigner des polices différentes d'une page à l'autre.
    """
    by_xref, out = {}, []
    for page in doc:
        names = {}
        for f in page.get_fonts(full=True):
            if f[0] not in by_xref:
                by_xref[f[0]] = None
                _, ext, _, buf = doc.extract_font(f[0])
                if ext == "cff":
                    cff = CFFFontSet()
                    cff.decompile(io.BytesIO(buf), None)
                    try:
                        by_xref[f[0]] = cff.topDictIndex[0].charset
                    except AttributeError:
                        pass
            if by_xref[f[0]]:
                names.setdefault(f[3].split("+")[-1], []).append(by_xref[f[0]])
        out.append(names)
    return out


def pick_charset(candidates, span):
    """Deux polices de même nom sur une page : celle dont les glyphes correspondent aux caractères lus."""
    if not candidates or len(candidates) == 1:
        return candidates[0] if candidates else None

    def agree(cs):
        return sum(0 <= gid < len(cs) and uni != 0xFFFD and glyph_text(cs[gid])[0] == unicodedata.normalize("NFKC", chr(uni))
                   for uni, gid, _, _ in span["chars"])
    return max(candidates, key=agree)


def is_ltr(ch):
    return ch.isdigit() or ("a" <= ch.lower() <= "z") or ch in "éèàçêôîùûâ"


def fix_direction(items):
    """items : lettres triées de droite à gauche. Les nombres et mots latins se lisent de gauche à droite."""
    out, run = [], []

    def flush():
        out.extend(reversed(run))
        run.clear()
    for i, it in enumerate(items):
        c = it["t"]
        if len(c) == 1 and is_ltr(c):
            run.append(it)
        elif run and c in "./,°-" and i + 1 < len(items) and len(items[i + 1]["t"]) == 1 and items[i + 1]["t"].isdigit():
            run.append(it)
        else:
            flush()
            out.append(it)
    flush()
    return out


def fix_spaces(letters):
    """letters : de droite à gauche. Une espace n'est gardée que si les deux lettres sont vraiment écartées.

    Dans les lignes « étirées » du PDF, une espace est insérée entre toutes les lettres d'un mot (« يط الب »),
    mais les lettres se touchent : on se fie à la distance mesurée, et aux formes liées (initiale + finale).
    """
    kept, previous = [], None
    for g in letters:
        if not g["t"].strip():
            if kept and kept[-1]["t"].strip():
                kept.append(g)
            continue
        if previous is not None:
            gap = previous["x0"] - g["x1"]
            touching = gap < 0.08 * g["s"] or (g["joined"] and previous["opens"])
            if touching and not kept[-1]["t"].strip():
                kept.pop()
            elif not touching and gap > 0.35 * g["s"] and kept[-1]["t"].strip():
                kept.append({**g, "t": " ", "joined": False, "opens": False})
        kept.append(g)
        previous = g
    return kept


MIRROR = str.maketrans("()[]{}«»", ")(][}{»«")


def clean(text, arabic):
    if arabic:  # les parenthèses sont dessinées en miroir dans un texte de droite à gauche
        text = text.translate(MIRROR)
        text = re.sub(r"\s+([،؛])\s*", r"\1 ", text)  # la virgule suit le mot : « توابعها ،مهما » -> « توابعها، مهما »
        text = re.sub(r"\s+([.)])(?=\s|$|[.\-)])", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()


def page_lines(page, charsets, unknown):
    glyphs = []
    for span in page.get_texttrace():
        if abs(span["dir"][1]) > 0.01 or span["dir"][0] < 0.99:
            continue  # filigrane incliné
        cs = pick_charset(charsets.get(span["font"].split("+")[-1]), span)
        for uni, gid, origin, bbox in span["chars"]:
            if cs and 0 <= gid < len(cs):
                text, mark = glyph_text(cs[gid])
                if text is None:
                    unknown[cs[gid]] = unknown.get(cs[gid], 0) + 1
                    continue
            else:
                text, mark = (unicodedata.normalize("NFKC", chr(uni)) if uni != 0xFFFD else None), False
                if text is None:
                    unknown["?"] = unknown.get("?", 0) + 1
                    continue
            if text == "":
                continue
            name = cs[gid] if cs and 0 <= gid < len(cs) else ""
            joined = bool(JOINED.search(name)) and SUFFIX.sub("", name) != "zerowidthnobreakspace"
            glyphs.append({"t": text, "mark": mark, "joined": joined, "opens": bool(OPENS.search(name)), "x": origin[0], "x0": bbox[0], "x1": bbox[2], "y": origin[1],
                           "s": span["size"]})
    # faux gras : la même lettre dessinée deux fois au même endroit (à une fraction de point près)
    seen, single = {}, []
    for g in glyphs:
        near = seen.setdefault(g["t"], [])
        if g["t"].strip() and any(abs(g["x"] - x) < 0.06 * g["s"] and abs(g["y"] - y) < 0.06 * g["s"] for x, y in near):
            continue
        near.append((g["x"], g["y"]))
        single.append(g)
    glyphs = single
    glyphs.sort(key=lambda g: g["y"])
    rows = []
    for g in glyphs:
        if rows and abs(rows[-1]["y"] - g["y"]) <= max(2.0, 0.22 * g["s"]):
            rows[-1]["g"].append(g)
        else:
            rows.append({"y": g["y"], "g": [g]})
    lines = []
    for r in rows:
        letters = [g for g in r["g"] if not g["mark"]]
        if letters:  # appels de note en exposant
            med = sorted(g["s"] for g in letters)[len(letters) // 2]
            letters = [g for g in letters if g["s"] >= 0.8 * med]
        if not any(g["t"].strip() for g in letters):
            continue
        chars = [c for g in letters for c in g["t"]]
        # une ligne sans aucune lettre (« 1996).- ») suit le sens arabe ; seules les lignes en français vont de gauche à droite
        arabic = any("\u0600" <= c <= "\u06ff" for c in chars) or not any(c.isalpha() for c in chars)
        letters.sort(key=lambda g: (-1 if arabic else 1) * (g["x0"] + g["x1"]) / 2)
        for m in (g for g in r["g"] if g["mark"]):  # signe : rattaché à la lettre qu'il surmonte
            cx = (m["x0"] + m["x1"]) / 2
            real = [g for g in letters if g["t"].strip()]
            if real:
                host = min(real, key=lambda g: abs((g["x0"] + g["x1"]) / 2 - cx))
                host.setdefault("marks", []).append(m["t"])
        if arabic:
            letters = fix_spaces(letters)
        ordered = fix_direction(letters) if arabic else letters
        text = "".join(g["t"] + "".join(g.get("marks", [])) for g in ordered)
        real = [g for g in letters if g["t"].strip()]
        sizes = sorted(g["s"] for g in real)
        lines.append({"y": round(r["y"], 1), "size": round(sizes[len(sizes) // 2], 1),
                      "x0": round(min(g["x0"] for g in real), 1), "x1": round(max(g["x1"] for g in real), 1),
                      "text": clean(text, arabic)})
    return lines


def extract(path):
    doc = pymupdf.open(path)
    charsets = load_charsets(doc)
    unknown = {}
    pages = [{"page": i + 1, "lines": page_lines(p, charsets[i], unknown)} for i, p in enumerate(doc)]
    return pages, unknown


if __name__ == "__main__":
    pages, unknown = extract(sys.argv[1])
    with open(sys.argv[2], "w", encoding="utf-8") as fh:
        json.dump(pages, fh, ensure_ascii=False)
    print(len(pages), "pages,", sum(len(p["lines"]) for p in pages), "lignes ; glyphes inconnus :", unknown)
