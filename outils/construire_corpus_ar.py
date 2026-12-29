"""Construit data/raw/articles_ar.jsonl et codes.json (corpus arabe officiel + fiche de chaque code).

    python construire_corpus_ar.py <dossier des PDF arabes IORT> <dossier ia/data/raw>

Règles :
 - un article arabe prend le même numéro que l'article français (« 14 ثالثا » = 14-ter) ;
 - si le texte français cite une modification POSTÉRIEURE à l'édition arabe, le texte arabe est marqué
   « a_jour: false » : il n'est ni affiché ni donné au modèle, pour ne jamais présenter une version périmée.
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import decouper_articles_ar as D  # noqa: E402
import extraire_pdf_iort_ar as E  # noqa: E402

# Dates lues dans les PDF officiels (texte de promulgation, « تم الإنتهاء من المراجعة والتحيين يوم … »).
CODES = {
    "COC": dict(fr="Code des obligations et des contrats", ar="مجلة الالتزامات والعقود", pdf=None,
                promulgation_fr="Décret du 15 décembre 1906", promulgation_ar="أمر مؤرخ في 15 ديسمبر 1906",
                entree_en_vigueur=None, edition_fr="2023-04-04", edition_ar=None),
    "CSP": dict(fr="Code du statut personnel", ar="مجلة الأحوال الشخصية", pdf="StatutpersonnelArabe.pdf",
                promulgation_fr="Décret du 13 août 1956", promulgation_ar="أمر علي مؤرخ في 13 أوت 1956",
                entree_en_vigueur="1957-01-01", edition_fr="2024-02-05", edition_ar="2017-05-16"),
    "CT": dict(fr="Code du travail", ar="مجلة الشغل", pdf="travailArabe.pdf",
               promulgation_fr="Loi n° 66-27 du 30 avril 1966", promulgation_ar="قانون عدد 27 لسنة 1966 مؤرخ في 30 أفريل 1966",
               entree_en_vigueur="1966-05-01", edition_fr="2023-03-28", edition_ar="2018-10-24"),
    "CCOM": dict(fr="Code de commerce", ar="المجلة التجارية", pdf="CommerceArabe.pdf",
                 promulgation_fr="Loi n° 59-129 du 5 octobre 1959", promulgation_ar="قانون عدد 129 لسنة 1959 مؤرخ في 5 أكتوبر 1959",
                 entree_en_vigueur="1960-01-01", edition_fr="2024-02-15", edition_ar="2019-03-21"),
    "CPCC": dict(fr="Code de procédure civile et commerciale", ar="مجلة المرافعات المدنية والتجارية",
                 pdf="ProcedurecivilecomArabe.pdf",
                 promulgation_fr="Loi n° 59-130 du 5 octobre 1959", promulgation_ar="قانون عدد 130 لسنة 1959 مؤرخ في 5 أكتوبر 1959",
                 entree_en_vigueur="1960-01-01", edition_fr="2017-01-12", edition_ar="2017-01-12"),
    "CPP": dict(fr="Code de procédure pénale", ar="مجلة الإجراءات الجزائية", pdf="ProcedurepenaleArabe.pdf",
                promulgation_fr="Loi n° 68-23 du 24 juillet 1968", promulgation_ar="قانون عدد 23 لسنة 1968 مؤرخ في 24 جويلية 1968",
                entree_en_vigueur=None, edition_fr="2023-03-30", edition_ar="2017-06-09"),
    "CP": dict(fr="Code pénal", ar="المجلة الجزائية", pdf="PenalArabe.pdf",
               promulgation_fr="Décret du 9 juillet 1913", promulgation_ar="أمر مؤرخ في 9 جويلية 1913",
               entree_en_vigueur="1914-01-01", edition_fr=None, edition_ar="2019-06-25"),
    "CSC": dict(fr="Code des sociétés commerciales", ar="مجلة الشركات التجارية", pdf="societeArabe.pdf",
                promulgation_fr="Loi n° 2000-93 du 3 novembre 2000", promulgation_ar="قانون عدد 93 لسنة 2000 مؤرخ في 3 نوفمبر 2000",
                entree_en_vigueur=None, edition_fr=None, edition_ar="2018-10-16"),
}
# Numérotations qui diffèrent entre les deux éditions officielles.
OVERRIDES = {
    "CPP": {"342 ثالثا": "342-3", "342 رابعا": "342-4", "342 خامسا": "342-5"},
    # décret-loi n° 2011-106 : « 101 ter » et « 101 quater » en français, « 101 ثانيا » et « 101 ثالثا » en arabe
    "CP": {"101 ثانيا": "101-ter", "101 ثالثا": "101-quater",
           "257 ثانيا": "257-bis"},  # pas de « 257 مكرر » dans l'édition arabe
}
MONTHS = {"janvier": 1, "février": 2, "fevrier": 2, "mars": 3, "avril": 4, "mai": 5, "juin": 6, "juillet": 7,
          "août": 8, "aout": 8, "septembre": 9, "octobre": 10, "novembre": 11, "décembre": 12, "decembre": 12}
DATE_FR = re.compile(r"\b(\d{1,2})(?:er)?\s+(" + "|".join(MONTHS) + r")\s+((?:19|20)\d{2})", re.I)
AMEND = re.compile(r"(modifi|ajout|remplac|compl[ée]t|abrog|insér|loi|décret|note)", re.I)


def norm_num(value):
    v = str(value).strip().lower().replace(" ", "-")
    for a, b in (("quinter", "quinquies"), ("quarter", "quater"), ("sexties", "sexies")):
        v = v.replace(a, b)
    return v


def last_amendment(rec):
    """Date la plus récente d'une loi modificative citée dans la note ou dans une parenthèse du texte français."""
    zones = [rec.get("note_modification", ""), rec.get("derniere_modification_ref", "")]
    zones += [z for z in re.findall(r"\(([^()]{8,400})\)", rec["texte"]) if AMEND.search(z)]
    dates = []
    for z in zones:
        for d, m, y in DATE_FR.findall(z or ""):
            try:
                dates.append(dt.date(int(y), MONTHS[m.lower()], int(d)))
            except ValueError:
                pass
    return max(dates) if dates else None


def main(pdf_dir, raw_dir):
    pdf_dir, raw_dir = Path(pdf_dir), Path(raw_dir)
    fr = {}
    with open(raw_dir / "articles_en_vigueur.jsonl", encoding="utf-8") as fh:
        for line in fh:
            r = json.loads(line)
            fr[(r["code"], norm_num(r["article"]))] = r
    out, stats = [], {}
    for code, info in CODES.items():
        if not info["pdf"]:
            continue
        pages, unknown = E.extract(pdf_dir / info["pdf"])
        arts = D.parse(pages, OVERRIDES.get(code))
        edition = dt.date.fromisoformat(info["edition_ar"])
        has_fr = any(k[0] == code for k in fr)
        kept = stale = nofr = 0
        for a in arts:
            if a["statut"] == "abroge":
                continue
            num = a["article_num"]
            assert "?" not in num, (code, a["label_ar"])
            rec = fr.get((code, num))
            a_jour = True
            if has_fr and rec is None:
                nofr += 1     # numéro absent de l'édition française plus récente : probablement abrogé depuis
                a_jour = False
            elif rec is not None:
                last = last_amendment(rec)
                if last and last > edition:
                    a_jour = False
                    stale += 1
            kept += a_jour
            out.append({"id": f"{code}-{num}-ar", "code": code, "code_name": info["fr"], "code_name_ar": info["ar"],
                        "article": num, "label_ar": a["label_ar"], "livre": a["livre"], "titre": a["titre"],
                        "chapitre": a["chapitre"], "section": a["section"], "statut": "en vigueur",
                        "note_modification": a["note_ar"], "texte": a["texte_ar"], "langue": "ar", "a_jour": a_jour,
                        "source_file": info["pdf"], "page_pdf": a["page"], "edition_date": info["edition_ar"]})
        stats[code] = (len(arts), kept, stale, nofr, unknown)
    with open(raw_dir / "articles_ar.jsonl", "w", encoding="utf-8") as fh:
        for r in out:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    with open(raw_dir / "codes.json", "w", encoding="utf-8") as fh:
        json.dump([{"sigle": k, **{x: y for x, y in v.items() if x != "pdf"}} for k, v in CODES.items()], fh,
                  ensure_ascii=False, indent=1)
    for c, (n, k, s, m, u) in stats.items():
        print(f"{c:5} {n} articles arabes lus, {k} retenus, {s} périmés (modifiés après l'édition arabe), {m} sans équivalent français récent")
    print(len(out), "enregistrements écrits")


if __name__ == "__main__":
    main(*sys.argv[1:3])
