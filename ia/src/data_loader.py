import json
import csv
import re
from pathlib import Path


def load_jsonl(path: Path) -> list[dict]:
    items = []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                items.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return items


def load_json(path: Path) -> list[dict]:
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if isinstance(data, dict):
        for key in ("articles", "data", "items", "records"):
            if key in data and isinstance(data[key], list):
                return data[key]
        return [data]
    return data if isinstance(data, list) else []


def load_csv(path: Path) -> list[dict]:
    items = []
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f)
        for row in reader:
            items.append(dict(row))
    return items


def _pick(rec: dict, keys: list[str], default: str = "") -> str:
    for k in keys:
        if k in rec and rec[k] not in (None, ""):
            return str(rec[k]).strip()
    return default


def normalize_num(value: str) -> str:
    """Une seule écriture des suffixes, comme sur le site : « 14-quinter » -> « 14-quinquies »."""
    v = re.sub(r"\s+", "-", str(value).strip().lower())
    return v.replace("quinter", "quinquies").replace("quarter", "quater").replace("sexties", "sexies")


def normalize_article_record(rec: dict) -> dict | None:
    """Mappe les schémas hétérogènes vers une forme canonique."""
    code = _pick(rec, ["code", "Code", "code_name", "nom_code", "source", "law_code"], "UNKNOWN")
    num = _pick(rec, ["article", "Article", "numero", "num", "article_number", "num_article", "الفصل"], "")
    text = _pick(rec, ["texte", "text", "content", "contenu", "body", "article_text", "نص"], "")
    lang = _pick(rec, ["langue", "language", "lang", "lang_code"], "fr")

    if not text:
        return None

    return {
        "code": code,
        "article": normalize_num(num),
        "texte": text,
        "langue": lang.lower(),
        "titres": " ".join(str(rec.get(k, "") or "") for k in ("livre", "titre", "chapitre", "section")).strip(),
        "source": _pick(rec, ["source", "filename", "file"], ""),
    }


def _is_repealed(rec: dict) -> bool:
    """« abrogé » / « abroge » / « abrogated » : ces articles ne doivent jamais être cités comme loi en vigueur."""
    statut = str(rec.get("statut", rec.get("status", ""))).lower()
    return statut.startswith("abrog")


def load_corrections(raw_dir: Path) -> dict[str, dict]:
    """corrections.json : corrections documentées du jeu de données (« id » -> champs à remplacer)."""
    path = raw_dir / "corrections.json"
    return {c["id"]: c for c in load_json(path)} if path.exists() else {}


def load_modifications(raw_dir: Path) -> dict[str, list[dict]]:
    """modifications.json : lois récentes. « CT-28 » -> [{etat, loi_fr, loi_ar, url, date}], de la plus ancienne à la plus récente."""
    path = raw_dir / "modifications.json"
    out: dict[str, list[dict]] = {}
    for law in sorted(load_json(path) if path.exists() else [], key=lambda x: x["date"]):
        info = {k: law[k] for k in ("loi_fr", "loi_ar", "url", "date")}
        for field, state in (("abroges", "abroge"), ("remplaces", "remplace"), ("partiels", "partiel")):
            for num in law.get(field, []):
                out.setdefault(f"{law['code']}-{num}", []).append({"etat": state, **info})
    return out


def later_law(changes: dict[str, list[dict]], key: str, edition: str) -> dict | None:
    """Dernière loi postérieure à l'édition du texte (une édition plus récente que la loi en tient déjà compte)."""
    newer = [m for m in changes.get(key, []) if m["date"] > (edition or "")]
    return newer[-1] if newer else None


def latest_editions(raw_dir: Path) -> dict[str, str]:
    """Sigle -> date de l'édition la plus récente, toutes langues confondues (codes.json)."""
    path = raw_dir / "codes.json"
    return {c["sigle"]: max(c.get("edition_fr") or "", c.get("edition_ar") or "") for c in load_json(path)} if path.exists() else {}


def repealed_articles(raw_dir: Path) -> set[str]:
    """Articles abrogés d'après corrections.json et modifications.json."""
    changes, editions = load_modifications(raw_dir), latest_editions(raw_dir)
    laws = {i: later_law(changes, i, editions.get(i.split("-")[0], "")) for i in changes}
    return {i for i, c in load_corrections(raw_dir).items() if _is_repealed(c)} \
        | {i for i, m in laws.items() if m and m["etat"] == "abroge"}


def load_all_articles(raw_dir: Path, include_pdfs: bool = False, include_repealed: bool = False) -> list[dict]:
    """Charge les articles EN VIGUEUR : articles_en_vigueur.jsonl (3 504, français) + articles_ar.jsonl (arabe),
    avec les compléments (articles_fr_ajouts.jsonl) et les corrections documentées (corrections.json).

    Un texte marqué « a_jour: false » (dépassé par une loi que cite l'autre langue) n'est pas chargé.

    Avant : les trois fichiers (jsonl + json + csv) étaient lus, soit 10 554 enregistrements pour 3 504 articles
    réels, abrogés compris (ex. « COC-110-plage » = placeholder d'une plage abrogée), cités ensuite comme loi.
    Les deux autres fichiers ne servent que de repli si le jsonl est absent.
    """
    articles = []
    corrections = load_corrections(raw_dir)
    changed = load_modifications(raw_dir)
    repealed = repealed_articles(raw_dir)
    # articles_fr_ajouts.jsonl : textes français complets ou nouveaux codes (outils/importer_code.py)
    additions = {r["id"]: r for r in load_jsonl(raw_dir / "articles_fr_ajouts.jsonl")} \
        if (raw_dir / "articles_fr_ajouts.jsonl").exists() else {}
    sources = [
        ("articles_en_vigueur.jsonl", load_jsonl),
        ("articles_tous_codes.json", load_json),
        ("articles_tous_codes.csv", load_csv),
    ]
    for fname, loader in sources:
        path = raw_dir / fname
        if not path.exists():
            continue
        records = loader(path)
        known = {r.get("id") for r in records}
        for rec in [*records, *(r for i, r in additions.items() if i not in known)]:
            rec = {**rec, **additions.get(rec.get("id"), {})}
            rec = {**rec, **{k: v for k, v in corrections.get(rec.get("id"), {}).items() if k != "motif"}}
            if rec.get("a_jour") is False or (not include_repealed and _is_repealed(rec)):
                continue
            n = normalize_article_record(rec)
            if n and not include_repealed and f"{n['code']}-{n['article']}" in repealed:
                continue
            if n:
                # texte remplacé par une loi plus récente que l'édition : à signaler
                n["modif"] = later_law(changed, f"{n['code']}-{n['article']}", rec.get("edition_date"))
                n["source_file"] = path.name
                articles.append(n)
        if articles:
            break  # un seul fichier suffit : les autres sont des copies du même contenu

    arabic = raw_dir / "articles_ar.jsonl"
    if arabic.exists():
        for rec in load_jsonl(arabic):
            if rec.get("a_jour") is False or (not include_repealed and _is_repealed(rec)):
                continue
            if f"{rec['code']}-{rec['article']}" in repealed:
                continue  # abrogé d'après l'édition française, plus récente
            n = normalize_article_record(rec)
            if n:
                n["modif"] = later_law(changed, f"{n['code']}-{n['article']}", rec.get("edition_date"))
                n["source_file"] = arabic.name
                articles.append(n)

    if include_pdfs:
        for pdf in raw_dir.glob("*.pdf"):
            articles.extend(load_pdf_articles(pdf))

    return articles


def load_pdf_articles(pdf_path: Path) -> list[dict]:
    """Extraction heuristique par article depuis un PDF."""
    try:
        from pypdf import PdfReader
    except ImportError:
        return []

    reader = PdfReader(str(pdf_path))
    text = "\n".join((p.extract_text() or "") for p in reader.pages)

    pattern = re.compile(r"(?:Article|الفصل|المادة)\s+(\d+[a-zA-Z]?)", re.UNICODE)
    matches = list(pattern.finditer(text))
    articles = []

    code = pdf_path.stem.split("_")[0]

    for i, m in enumerate(matches):
        start = m.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        chunk_text = text[start:end].strip()
        if len(chunk_text) < 20:
            continue
        articles.append({
            "code": code,
            "article": m.group(1),
            "texte": chunk_text,
            "langue": "ar" if re.search(r"[\u0600-\u06FF]", chunk_text) else "fr",
            "source": pdf_path.name,
            "source_file": pdf_path.name,
        })
    return articles


def _normalize_faq(rec: dict) -> dict | None:
    q = _pick(rec, ["question", "Question", "Q", "q", "السؤال"], "")
    a = _pick(rec, ["answer", "Answer", "reponse", "réponse", "A", "a", "الجواب", "الإجابة"], "")
    if not q or not a:
        return None
    lang = _pick(rec, ["langue", "language", "lang"], "ar" if re.search(r"[\u0600-\u06FF]", q) else "fr")
    return {
        "question": q,
        "answer": a,
        "langue": lang.lower(),
        # article de loi cité par la FAQ (colonnes « code » et « article » du fichier A6)
        "ref_code": _pick(rec, ["code", "Code"], ""),
        "ref_article": normalize_num(_pick(rec, ["article", "Article"], "")),
    }


def load_faq(raw_dir: Path) -> list[dict]:
    for fname in ("A6_faq_juridique_brouillon.jsonl", "A6_faq_juridique_brouillon.csv"):
        path = raw_dir / fname
        if not path.exists():
            continue
        raw = load_jsonl(path) if fname.endswith(".jsonl") else load_csv(path)
        repealed = repealed_articles(raw_dir)  # une fiche fondée sur un article abrogé n'oriente plus la recherche
        return [x for x in (_normalize_faq(r) for r in raw) if x and f"{x['ref_code']}-{x['ref_article']}" not in repealed]
    return []
