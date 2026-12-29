"""Découpe en articles le texte extrait par extraire_pdf_iort_ar.py (codes tunisiens en arabe, éditions IORT)."""
import collections
import json
import re
import sys

ORD = {"مكرر": "bis", "ثالثا": "ter", "رابعا": "quater", "خامسا": "quinquies", "سادسا": "sexies",
       "سابعا": "septies", "ثامنا": "octies", "تاسعا": "nonies", "عاشرا": "decies"}
SHADDA = re.compile("[\u064b-\u0652]")
WORDS = "|".join(list(ORD) + ["ثانيا"])
HEAD = re.compile(rf"^ا?لفصل\s+(الأول|الاول|\d+)(?:\s*-\s*(\d+))?(?:\s*\(?({WORDS})\)?)?(?:\s+(مكرر))?\s*(?=[.\-:(ـ–\n]|$)")
SECTION = [("livre", r"^(الكتاب|الجزء)\s"), ("titre", r"^(العنوان)\s"), ("chapitre", r"^(الباب)\s"),
           ("section", r"^(القسم|الفرع|المبحث|المادة)\s")]
NOTE = re.compile(r"^\s*[.\-]*\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*[.\-:–]*\s*")
LOOSE = re.compile(r"^\s*[.\-]*\s*\((.{10,400}?)\)?\s*\.\s*[-–ـ]\s*")  # parenthèse mal fermée dans le PDF
REPEALED = re.compile(r"(ألغي|ألغيت|ملغى|حذف)")


FIRST = re.compile(r"^ا ?ل ?ف ?ص ?ل ?ا ?ل ?أ ?و[\u064b-\u0652]? ?[\u064b-\u0652]?ل(?= ?[.\-:(])")


def bare(t):
    return SHADDA.sub("", t)


def to_reference_layout(pages):
    """Ramène une autre mise en page (ex. COC en A4) à celle des petits codes IORT : corps 11 pt, marge droite à 326,
    texte centré sur 184. Les règles de découpe ci-dessous (alinéas, titres centrés, notes) sont écrites pour elle."""
    lines = [ln for p in pages for ln in p["lines"]]
    body = collections.Counter(ln["size"] for ln in lines).most_common(1)[0][0]
    text = [ln for ln in lines if ln["size"] == body and ln["x1"] - ln["x0"] > 20 * body]  # lignes pleines
    right = max(x for x, n in collections.Counter(round(ln["x1"]) for ln in text).items() if n > len(text) / 20)
    left = min(x for x, n in collections.Counter(round(ln["x0"]) for ln in text).items() if n > len(text) / 20)
    if abs(right - 326) < 8:
        return pages
    k, centre = 142 / ((right - left) / 2), (left + right) / 2
    return [{**p, "lines": [{**ln, "x0": 184 + (ln["x0"] - centre) * k, "x1": 184 + (ln["x1"] - centre) * k,
                            "size": round(ln["size"] * 11 / body, 1)} for ln in p["lines"]]} for p in pages]


def parse(pages, overrides=None):
    overrides = overrides or {}
    pages = to_reference_layout(pages)
    items = []
    for p in pages:
        for ln in p["lines"]:
            if ln["size"] < 9.8:
                continue  # notes de bas de page, numéros de page
            if not re.search("[\u0600-\u06ff]", ln["text"]) and (re.search("[A-Za-z]", ln["text"]) or ln["x1"] < 300):
                continue  # partie française ; mais une ligne « 1996).- » ou « 500 » fait partie de l'article
            ln["text"] = FIRST.sub("الفصل الأول", ln["text"])  # titre parfois espacé lettre à lettre
            items.append((p["page"], ln))
    segs, cur = [], None
    for i, (pg, ln) in enumerate(items):
        m = HEAD.match(bare(ln["text"])) if 300 < ln["x1"] < 320 else None
        if m:
            num = 1 if not m.group(1).isdigit() else int(m.group(1))
            if num == 1 and not m.group(2) and not m.group(3):
                cur = {"heads": [], "start": i}
                segs.append(cur)
            if cur is None:
                continue
            last = cur["heads"][-1]["num"] if cur["heads"] else 0
            if last <= num <= last + 200:
                cur["heads"].append({"i": i, "num": num, "sub": m.group(2), "ord": m.group(3), "bis2": m.group(4)})
    # « الجزء » est le premier niveau du Code pénal, mais une subdivision dans les codes divisés en « كتاب »
    books = any(re.match(r"^الكتاب\s", bare(ln["text"])) for _, ln in items)
    sections = [(lv, rx.replace("(الكتاب|الجزء)", "(الكتاب)").replace("المبحث", "المبحث|الجزء") if books else rx)
                for lv, rx in SECTION]
    main = max(segs, key=lambda s: len(s["heads"]))
    nxt = [s["start"] for s in segs if s["start"] > main["start"]]
    end_all = min([s for s in nxt if s > main["heads"][-1]["i"]] or [len(items)])
    heads = main["heads"]

    def is_heading(ln):
        t = bare(ln["text"])
        centred = ln["x1"] < 306 and ln["x0"] > 48 and abs((ln["x0"] + ln["x1"]) / 2 - 184) < 14
        return centred and (ln["size"] >= 11.5 or any(re.match(r, t) for _, r in sections))

    state = {"livre": "", "titre": "", "chapitre": "", "section": ""}
    order = list(state)

    def feed_heading(block):
        """block : lignes centrées consécutives ; « الباب الثاني » puis son intitulé."""
        level, parts = None, []

        def commit():
            if level:
                state[level] = " - ".join(x for x in parts if x)
                for lower in order[order.index(level) + 1:]:
                    state[lower] = ""
        for t in block:
            hit = next((lv for lv, r in sections if re.match(r, bare(t))), None)
            if hit:
                commit()
                level, parts = hit, [t]
            elif level:
                if len(parts) > 1:
                    parts[-1] += " " + t
                else:
                    parts.append(t)
        commit()

    first = heads[0]["i"]
    back = first - 1
    while back >= 0 and is_heading(items[back][1]):
        back -= 1
    feed_heading([items[k][1]["text"] for k in range(back + 1, first)])

    arts, centred_lines = [], {}
    for h, nx in zip(heads, heads[1:] + [None]):
        stop = nx["i"] if nx else end_all
        paras, block, ended = [], [], False
        meta = dict(state)
        for k in range(h["i"], stop):
            ln = items[k][1]
            if k > h["i"] and is_heading(ln):
                if nx is None:
                    break  # après le dernier article : textes annexes
                block.append(ln["text"])
                ended = True
                continue
            if ended:
                # une ligne isolée après un intertitre (sous-titre long, note) : rattachée à l'intertitre
                block.append(ln["text"])
                continue
            if not paras or ln["x1"] < 320:
                if paras and ln["x1"] < 300 and ln["x0"] > 60 and abs((ln["x0"] + ln["x1"]) / 2 - 184) < 4:
                    centred_lines.setdefault(h["i"], set()).add(ln["text"])
                paras.append(ln["text"])
            else:
                paras[-1] += " " + ln["text"]
        if block:
            feed_heading(block)
        # « الفصلان 336 و337 (ألغيا بالقانون…) » : mention d'articles abrogés placée après celui-ci
        for n, para in enumerate(paras[1:], 1):
            if re.match(r"^(الفصلان|الفصول)\s.{0,80}?\(?\s*(ألغي|أبطل|ألغت|حذف)", bare(para)):
                paras = paras[:n]
                break
        # intertitre composé dans le corps du texte : ligne centrée, sans ponctuation, en fin d'article
        while len(paras) > 1 and paras[-1] in centred_lines.get(h["i"], ()) and not re.search(r"[.:؛،)»]$", paras[-1]):
            paras.pop()
        raw = "\n".join(paras)
        m = HEAD.match(bare(raw))
        label = bare(raw)[:m.end()].strip()
        # retirer l'en-tête en respectant les signes
        n, j = 0, 0
        while n < m.end():
            if not SHADDA.match(raw[j]):
                n += 1
            j += 1
        body = raw[j:]
        note = ""
        nm = NOTE.match(body.replace("\n", " ")) or LOOSE.match(body.replace("\n", " "))
        if nm and re.search(r"(أضيف|نقح|ألغي|ألغيت|عوض|حذف|تمم|غير|المصادق|عدد \d+ لسنة|الأمر المؤرخ|بالأمر|بالمرسوم)", bare(nm.group(1))):
            note = nm.group(1).strip()
            body = body.replace("\n", " ", body[:nm.end()].count("\n"))[nm.end():]
        body = re.sub("[\ue000-\uf8ff]", "-", body)  # puces des polices Symbol/Wingdings
        body = re.sub(r"\s*_{4,}\s*", " ", body)  # trait des notes de bas de page
        body = re.sub(r"^[\s.\-:–ـ]+(?=[^\s])", "", body).strip()
        if re.fullmatch(r"\(\s*(ألغي|ألغيت|حذف)[^()]*\)\s*\.?", bare(body)):
            note, body = body.strip("(). "), ""
        num = str(h["num"])
        if h["sub"]:
            num += "-" + h["sub"]
        key = " ".join(x for x in (h["ord"], h["bis2"]) if x)
        suffix = "-".join(ORD.get(x, "?" + x) for x in (h["ord"], h["bis2"]) if x)
        if suffix:
            num += "-" + suffix
        num = overrides.get(f"{h['num']} {key}".strip(), num)
        repealed = (REPEALED.search(bare(note)) is not None and len(body) < 40) or not body
        arts.append({"article_num": num, "label_ar": label, "texte_ar": body, "note_ar": note,
                     "statut": "abroge" if repealed else "en_vigueur", "page": items[h["i"]][0], **meta})
    return arts


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as fh:
        res = parse(json.load(fh))
    with open(sys.argv[2], "w", encoding="utf-8") as fh:
        json.dump(res, fh, ensure_ascii=False, indent=1)
    print(len(res), "articles")
