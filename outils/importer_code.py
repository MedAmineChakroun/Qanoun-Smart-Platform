"""Ajoute ou met à jour un code à partir du PDF officiel de l'IORT, puis régénère les données du site.

    python importer_code.py CP  fr  Code_penal_fr.pdf        --edition 2024-05-10
    python importer_code.py CSC fr  code_societes_fr.pdf     --edition 2022-02-10
    python importer_code.py COC ar  COC_arabe.pdf            --edition 2024-03-31

--edition : date « mise à jour le … » / « تم الانتهاء من المراجعة والتحيين يوم … » imprimée au début du PDF.
Ajoutez --essai pour voir le résultat sans rien écrire. Après l'import, relancez « 2-lancer.bat ».
Français : ia/data/raw/articles_fr_ajouts.jsonl (complète ou remplace le texte d'articles_en_vigueur.jsonl).
Arabe    : ia/data/raw/articles_ar.jsonl.
Si le PDF n'indique qu'une année, donnez à --edition une date prudente (le 1er janvier) et ajoutez --libelle 2010.
Un texte plus ancien que la dernière loi connue par l'autre langue est écarté automatiquement (actualiser_validite.py).
"""
import argparse
import collections
import datetime as dt
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
RAW = next((p for p in (HERE.parent / "ia/data/raw", HERE.parent / "Qanoun-AI/ia/data/raw") if p.exists()), None)


def read(path):
    return [json.loads(line) for line in open(path, encoding="utf-8") if line.strip()] if path.exists() else []


def write(path, rows):
    with open(path, "w", encoding="utf-8") as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("code", help="sigle : COC, CSP, CT, CCOM, CPCC, CPP, CP ou CSC")
    ap.add_argument("langue", choices=["fr", "ar"])
    ap.add_argument("pdf")
    ap.add_argument("--edition", required=True, help="AAAA-MM-JJ")
    ap.add_argument("--libelle", default="", help="édition affichée si la date exacte n'est pas imprimée, ex. 2010")
    ap.add_argument("--essai", action="store_true")
    args = ap.parse_args()
    if RAW is None:
        raise SystemExit("Dossier ia/data/raw introuvable : gardez « outils » à côté de « ia ».")
    if not Path(args.pdf).exists():
        raise SystemExit(f"Fichier introuvable : {args.pdf}")
    dt.date.fromisoformat(args.edition)
    codes = json.loads((RAW / "codes.json").read_text(encoding="utf-8"))
    info = next((c for c in codes if c["sigle"] == args.code.upper()), None)
    if info is None:
        raise SystemExit(f"Code inconnu : {args.code}. Connus : {', '.join(c['sigle'] for c in codes)}")
    code = info["sigle"]

    from actualiser_validite import actualiser
    from construire_corpus_ar import OVERRIDES, norm_num

    base = {(r["code"], norm_num(r["article"])): r for r in read(RAW / "articles_en_vigueur.jsonl")}
    if args.langue == "fr":
        from decouper_articles_fr import WARNINGS, parse

        found = parse(args.pdf)
        for num, line in WARNINGS:
            print(f"À vérifier : texte trouvé sous un intertitre après l'article {num} : {line}")
        rows = []
        for a in found:
            if a["statut"] != "en vigueur":
                continue
            row = {"id": f"{code}-{a['article']}", "code": code, "code_name": info["fr"], "article": a["article"],
                   "texte": a["texte"], "note_modification": a["note"], "statut": "en vigueur", "langue": "fr",
                   "source_file": Path(args.pdf).name, "edition_date": args.edition}
            known = base.get((code, a["article"]))
            if known:
                row["id"], row["article"] = known["id"], known["article"]
            else:
                row.update({k: a[k] for k in ("livre", "titre", "chapitre", "section")})
            rows.append(row)
        target = RAW / "articles_fr_ajouts.jsonl"
    else:
        from decouper_articles_ar import parse
        from extraire_pdf_iort_ar import extract

        pages, unknown = extract(args.pdf)
        if unknown:
            print("Signes non reconnus (à vérifier dans le résultat) :", dict(list(unknown.items())[:8]))
        found = parse(pages, OVERRIDES.get(code))
        rows = []
        for a in found:
            if a["statut"] == "abroge":
                continue
            rows.append({"id": f"{code}-{a['article_num']}-ar", "code": code, "code_name": info["fr"], "code_name_ar": info["ar"],
                         "article": a["article_num"], "label_ar": a["label_ar"], "livre": a["livre"], "titre": a["titre"],
                         "chapitre": a["chapitre"], "section": a["section"], "statut": "en vigueur",
                         "note_modification": a["note_ar"], "texte": a["texte_ar"], "langue": "ar",
                         "source_file": Path(args.pdf).name, "page_pdf": a["page"], "edition_date": args.edition})
        target = RAW / "articles_ar.jsonl"

    # Contrôles affichés avant d'écrire quoi que ce soit
    nums = [str(r["article"]) for r in rows]
    twice = [n for n, c in collections.Counter(nums).items() if c > 1]
    ints = sorted({int(n) for n in nums if n.isdigit()})
    missing = [n for n in range(1, (ints or [0])[-1] + 1) if n not in set(ints)]
    print(f"{info['fr']} ({args.langue}) : {len(rows)} articles en vigueur, du {nums[0]} au {nums[-1]}, "
          f"{len(found) - len(rows)} abrogés")
    print("Numéros en double :", twice or "aucun")
    print("Numéros absents (normal seulement s'ils sont abrogés) :", missing[:60] or "aucun")
    for r in (rows[0], rows[len(rows) // 2], rows[-1]):
        print(f"  {r['article']} : {re.sub(chr(10), ' ', r['texte'])[:110]}")
    if twice:
        raise SystemExit("Import annulé : des numéros sont en double.")
    if args.essai:
        print("Essai : rien n'a été écrit.")
        return
    kept = [r for r in read(target) if r["code"] != code]
    write(target, kept + rows)
    info["edition_" + args.langue] = args.edition
    info.pop("edition_" + args.langue + "_libelle", None)
    if args.libelle:
        info["edition_" + args.langue + "_libelle"] = args.libelle
    (RAW / "codes.json").write_text(json.dumps(codes, ensure_ascii=False, indent=1), encoding="utf-8")
    if args.langue == "fr":  # le nouveau texte remplace les articles signalés comme incomplets
        fixes = json.loads((RAW / "corrections.json").read_text(encoding="utf-8"))
        fixes = [c for c in fixes if not (c.get("fr_incomplet") and c["id"].split("-")[0] == code)]
        (RAW / "corrections.json").write_text(json.dumps(fixes, ensure_ascii=False, indent=1), encoding="utf-8")
    actualiser(RAW)
    print(f"Écrit dans {target.name}. Régénérez le site : dans frontend, « npm run donnees », puis relancez la plateforme.")


if __name__ == "__main__":
    main()
