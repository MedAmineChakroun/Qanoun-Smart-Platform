"""Découpe en articles un code en français (PDF de l'IORT avec couche texte)."""
import re

import pymupdf

SUFFIX = {"bis": "bis", "ter": "ter", "quater": "quater", "quarter": "quater", "quinquies": "quinquies",
          "quinter": "quinquies", "sexies": "sexies", "septies": "septies", "octies": "octies", "nonies": "nonies",
          "sexis": "sexies", "quinques": "quinquies", "quintes": "quinquies", "quinto": "quinquies"}  # graphies du JORT
HEAD = re.compile(r"^(?:Article|Art\.?)\s+(premier|1\s?er|\d+)(?:\s*-\s*(\d+)(?=\s*[.(\-–]))?(?:\s*(" + "|".join(SUFFIX)
                  + r"))?\s*(?:\((?:nouveau|nouvelle)\)\s*)?(?=[.\-–(:]|$)", re.I)
# Un intertitre porte un numéro (« TITRE II », « Section première », « Sous-titre deux ») : une ligne de texte peut
# commencer par « titre d'héritier… » ou « section. », elle ne doit pas être prise pour un intertitre.
RANK = r"\s*[-–:.]?\s*(?:[IVXL]+\b|\d+|premi|prélimin|un\b|une\b|deux|trois|quatr|cinq|six|sept|huit|neuv|neuf|dix|onz|douz|uniqu|second)"
SECTIONS = [("livre", re.compile(r"^(?:Livre|LIVRE)" + RANK, re.I)), ("titre", re.compile(r"^(?:Titre|TITRE)" + RANK, re.I)),
            ("chapitre", re.compile(r"^(?:Sous[- ]?titre|(?:Sous[- ]?)?chapitre)" + RANK, re.I)),
            ("section", re.compile(r"^(?:(?:Sous[- ]?)?section|paragraphe|parag\.?|§)" + RANK, re.I))]
NOTE = re.compile(r"^\s*[.\-–]*\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*[.\-–:]*\s*")
AMEND = re.compile(r"(modifi|ajout|abrog|remplac|insér|complét|loi|décret)", re.I)


WARNINGS = []  # (article, ligne) : texte trouvé après un intertitre, à vérifier à la main


def pdf_lines(path):
    """[(page, taille, x0, texte, x1)] sans filigrane incliné, notes de bas de page ni numéros de page."""
    out = []
    for number, page in enumerate(pymupdf.open(path), 1):
        rows = []
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                if abs(line["dir"][1]) > 0.01:
                    continue
                spans = [s for s in line["spans"] if s["text"].strip()]
                if not spans:
                    continue
                size = max(s["size"] for s in spans)
                text = "".join(s["text"] for s in line["spans"] if s["size"] >= 0.72 * size or not s["text"].strip())
                rows.append((round(line["bbox"][3], 1), line["bbox"][0], size, text, line["bbox"][2]))
        rows.sort()
        merged = []
        for y, x, size, text, x1 in rows:  # morceaux d'une même ligne
            if merged and abs(merged[-1][0] - y) < 2.5:
                merged[-1][3].append((x, text))
                merged[-1][2] = max(merged[-1][2], size)
                merged[-1][1] = min(merged[-1][1], x)
                merged[-1][4] = max(merged[-1][4], x1)
            else:
                merged.append([y, x, size, [(x, text)], x1])
        for _, x, size, parts, x1 in merged:
            text = re.sub(r"[\x00-\x08\x0e-\x1f\u00ad\u200b\ue000-\uf8ff]", "", " ".join(t for _, t in sorted(parts)))
            text = re.sub(r"\s+", " ", text).strip()
            if text and not re.fullmatch(r"\d{1,4}", text) and "Imprimerie Officielle" not in text:
                out.append((number, size, x, text, x1))
    return out


def parse(path):
    return parse_lines(pdf_lines(path))


def parse_lines(lines):
    """lines : [(page, taille, x0, texte[, x1])], dans l'ordre de lecture."""
    sizes = sorted(ln[1] for ln in lines)
    body = sizes[len(sizes) // 2]
    # « Article 13 « quinter » (Ajouté… » : suffixe corrigé par l'éditeur, mis entre guillemets
    quoted = re.compile(r"^(Article\s+\d+)\s*«\s*(" + "|".join(SUFFIX) + r")\s*»", re.I)
    lines = [(*ln[:3], quoted.sub(r"\1 \2", ln[3]), *ln[4:]) for ln in lines]
    lines = [ln for ln in lines if ln[1] >= body - 1.2]  # notes de bas de page : plus petites
    starts, segments = [], []
    for i, (_, _, _, text, *_) in enumerate(lines):
        m = HEAD.match(text)
        if not m:
            continue
        num = 1 if not m.group(1).isdigit() else int(m.group(1))
        if num == 1 and not m.group(2) and not m.group(3):
            segments.append([])
        if segments and (not segments[-1] or segments[-1][-1][1] <= num <= segments[-1][-1][1] + 250):
            segments[-1].append((i, num, m))
    if not segments:
        raise SystemExit("Aucun article trouvé : le PDF n'a pas de couche texte, ou sa mise en page est différente.")
    starts = max(segments, key=len)
    later = [s[0][0] for s in segments if s and s[0][0] > starts[-1][0]]
    limit = min(later) if later else len(lines)
    state = {"livre": "", "titre": "", "chapitre": "", "section": ""}
    order = list(state)

    def section_of(text):
        return next((name for name, rx in SECTIONS if text[:1] in "LTSCPlp§" and not text[:1].islower()
                     and rx.match(text) and len(text) < 120), None)

    full = [ln for ln in lines if len(ln) > 4 and len(ln[3]) > 45]
    left = sorted(ln[2] for ln in full)[len(full) // 10] if full else 0
    right = sorted(ln[4] for ln in full)[-len(full) // 10] if full else 0

    def is_centred(ln):
        """Intertitre sans numéro (« Du mariage ») : ligne centrée, en retrait des deux côtés, sans ponctuation finale."""
        return (len(ln) > 4 and ln[2] - left > 24 and right - ln[4] > 24
                and abs((ln[2] - left) - (right - ln[4])) < 18 and not re.search(r"[.;,:)»]\s*$", ln[3]))

    def feed(block):
        level = None
        for text in block:
            hit = section_of(text)
            if hit:
                level = hit
                state[level] = text
                for lower in order[order.index(level) + 1:]:
                    state[lower] = ""
            elif level:
                state[level] += " " + text

    back = starts[0][0]
    while back > 0 and len(lines[back - 1][3]) < 90 and starts[0][0] - back < 12:
        back -= 1
    feed([ln[3] for ln in lines[back:starts[0][0]]])

    articles = []
    for (i, num, m), nxt in zip(starts, starts[1:] + [None]):
        stop = nxt[0] if nxt else limit
        meta, texts, headings = dict(state), [], []
        for k in range(i, stop):
            text = lines[k][3]
            if k > i and (headings or section_of(text) or is_centred(lines[k])):
                if nxt is None:
                    break  # après le dernier article : textes annexes
                headings.append(text)
            else:
                texts.append(text)
        lost = [t for t in headings if len(t) > 60 and re.search(r"[.;,]$", t)]
        if lost:
            WARNINGS.append((num, lost[0][:90]))
        feed(headings)
        full = re.sub(r"\s*_{4,}\s*", " ", " ".join(texts))  # trait de séparation des notes de bas de page
        rest, note = full[m.end():], ""
        found = NOTE.match(rest)
        if found and AMEND.search(found.group(1)):
            note, rest = found.group(1).strip(), rest[found.end():]
        rest = re.sub(r"^[\s.\-–:]+", "", rest)
        rest = re.sub(r"[\s\u00a0\u00ad\u200b\ue000-\uf8ff]+$", "", rest)
        label = str(num) + (f"-{m.group(2)}" if m.group(2) else "") + (f"-{SUFFIX[m.group(3).lower()]}" if m.group(3) else "")
        repealed = (len(rest) < 25 and re.search("abrog", note + rest, re.I)) or not rest
        articles.append({"article": label, "texte": rest, "note": note, "statut": "abrogé" if repealed else "en vigueur",
                         "page": lines[i][0], **meta})
    return articles
