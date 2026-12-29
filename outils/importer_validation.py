"""Applique les décisions du juriste (feuille « FAQ » de juriste/validation-juriste.xlsx) à la FAQ.

    python outils/importer_validation.py            # applique
    python outils/importer_validation.py --essai    # montre seulement

Valider : la fiche est marquée validée. Corriger : la réponse est remplacée. Rejeter : la fiche est retirée.
Ensuite, relancez 1-installer.bat (il reconstruit l'index). Le glossaire se corrige dans frontend/src/data/glossaireArFr.js.
"""
import json
import sys
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent.parent
FAQ = ROOT / "ia/data/raw/A6_faq_juridique_brouillon.jsonl"


def main():
    ws = load_workbook(ROOT / "juriste/validation-juriste.xlsx", data_only=True)["FAQ"]
    head = {c.value: i for i, c in enumerate(ws[1])}
    todo = {r[head["N°"]]: (r[head["Décision"]], r[head["Réponse corrigée"]]) for r in ws.iter_rows(min_row=2, values_only=True)}
    kept, count = [], {"Valider": 0, "Corriger": 0, "Rejeter": 0}
    for line in FAQ.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        item = json.loads(line)
        decision, answer = todo.get(item["id"], (None, None))
        if decision == "Corriger" and not str(answer or "").strip():
            sys.exit(f"{item['id']} : « Corriger » sans réponse corrigée. Rien n'a été modifié.")
        if decision in count:
            count[decision] += 1
        if decision == "Rejeter":
            continue
        if decision == "Corriger":
            item["reponse"] = str(answer).strip()
        if decision in ("Valider", "Corriger"):
            item["statut_validation"] = "validé par un juriste"
        kept.append(json.dumps(item, ensure_ascii=False))
    print(", ".join(f"{k} : {v}" for k, v in count.items()), f"| sans décision : {len(todo) - sum(count.values())}")
    if "--essai" not in sys.argv:
        FAQ.write_text("\n".join(kept) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
