"""Compare le français et l'arabe : un texte plus ancien que la dernière loi qui a changé l'article n'est plus « à jour ».

    python actualiser_validite.py        (lancé automatiquement par importer_code.py)

Règle, article par article : si l'édition la plus récente (dans une langue) cite une loi postérieure à l'édition de
l'autre langue, le texte ancien reçoit « a_jour: false ». Il reste dans les données, mais le site et le chat ne
l'utilisent plus : ils montrent l'autre langue. Même règle si l'édition récente ne contient plus l'article (abrogé).
"""
import datetime as dt
import json
import re
from pathlib import Path

from construire_corpus_ar import last_amendment, norm_num

HERE = Path(__file__).resolve().parent
RAW = next((p for p in (HERE.parent / "ia/data/raw", HERE.parent / "Qanoun-AI/ia/data/raw") if p.exists()), None)
MOIS = {"جانفي": 1, "فيفري": 2, "مارس": 3, "أفريل": 4, "افريل": 4, "ماي": 5, "جوان": 6, "جويلية": 7, "أوت": 8, "اوت": 8,
        "سبتمبر": 9, "أكتوبر": 10, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12}
SIGNES = re.compile("[\u064b-\u0652]")
DATE_AR = re.compile(r"(\d{1,2}|غرة)\s*(" + "|".join(MOIS) + r")\s*((?:19|20)\d{2})")
LOI_AR = re.compile(r"عدد\s*\d+\s*لسنة\s*((?:19|20)\d{2})")
MENTION = re.compile(r"(نقح|أضيف|اضيف|ألغي|الغي|عوض|تمم|قانون|مرسوم|أمر)")


def derniere_modification_ar(rec):
    zones = [rec.get("note_modification") or ""] + [z for z in re.findall(r"\(([^()]{8,300})\)", rec["texte"]) if MENTION.search(SIGNES.sub("", z))]
    dates = []
    for z in (SIGNES.sub("", z) for z in zones):
        dates += [dt.date(int(y), MOIS[m], 1 if d == "غرة" else min(int(d), 28)) for d, m, y in DATE_AR.findall(z)]
        dates += [dt.date(int(y), 1, 1) for y in LOI_AR.findall(z)]  # rattrape une année mal imprimée dans la date
    return max(dates) if dates else None


def lire(path):
    return [json.loads(line) for line in open(path, encoding="utf-8") if line.strip()] if path.exists() else []


def ecrire(path, rows):
    with open(path, "w", encoding="utf-8") as fh:
        fh.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)


def jour(value):
    return dt.date.fromisoformat(value) if value else None


def actualiser(raw=None, verbeux=True):
    raw = Path(raw or RAW)
    codes = {c["sigle"]: c for c in json.loads((raw / "codes.json").read_text(encoding="utf-8"))}
    corrections = {c["id"]: c for c in json.loads((raw / "corrections.json").read_text(encoding="utf-8"))}
    ajouts, arabe = lire(raw / "articles_fr_ajouts.jsonl"), lire(raw / "articles_ar.jsonl")
    francais = {(r["code"], norm_num(r["article"])): r for r in lire(raw / "articles_en_vigueur.jsonl")
                if not str(corrections.get(r["id"], {}).get("statut", "")).startswith("abrog")}
    for r in ajouts:
        cle = (r["code"], norm_num(r["article"]))
        francais[cle] = {**francais.get(cle, {}), **r}
    par_ar = {(r["code"], norm_num(r["article"])): r for r in arabe}
    bilan = {}
    for r in arabe:
        fr, info = francais.get((r["code"], norm_num(r["article"]))), codes[r["code"]]
        ed_ar, ed_fr = jour(r["edition_date"]), jour(info.get("edition_fr"))
        if ed_fr is None:
            r["a_jour"] = True
        elif fr is None:
            r["a_jour"] = ed_fr <= ed_ar       # absent d'une édition française plus récente : abrogé depuis
        else:
            loi = last_amendment(fr)
            r["a_jour"] = not (loi and loi > ed_ar)
        if corrections.get(f"{r['code']}-{r['article']}", {}).get("ar_perime"):
            r["a_jour"] = False
        if not r["a_jour"]:
            bilan.setdefault((r["code"], "arabe"), []).append(r["article"])
    for r in ajouts:
        ar, info = par_ar.get((r["code"], norm_num(r["article"]))), codes[r["code"]]
        ed_fr, ed_ar = jour(r.get("edition_date")), jour(info.get("edition_ar"))
        r.pop("a_jour", None)
        if ed_ar is None or ed_fr is None:
            continue
        loi = derniere_modification_ar(ar) if ar else None
        if (ar is None and ed_ar > ed_fr) or (loi and loi > ed_fr) or corrections.get(r["id"], {}).get("fr_perime"):
            r["a_jour"] = False
            bilan.setdefault((r["code"], "français"), []).append(r["article"])
    ecrire(raw / "articles_ar.jsonl", arabe)
    ecrire(raw / "articles_fr_ajouts.jsonl", ajouts)
    if verbeux:
        for (code, langue), nums in bilan.items():
            print(f"  {code} : {len(nums)} texte(s) en {langue} dépassé(s), non affiché(s) : {', '.join(map(str, nums))}")
    return bilan


if __name__ == "__main__":
    actualiser()
