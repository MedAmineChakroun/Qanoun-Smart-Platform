"""Crée juriste/validation-juriste.xlsx : la FAQ, le glossaire et les points juridiques à faire valider.

    python outils/creer_dossier_juriste.py
"""
import json
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ia"))
from src.data_loader import load_all_articles, later_law, load_jsonl, load_modifications, repealed_articles  # noqa: E402
from src.prompt import code_name  # noqa: E402

RAW = ROOT / "ia/data/raw"
OUT = ROOT / "juriste/validation-juriste.xlsx"
CHOICES = ("Valider", "Corriger", "Rejeter")
FONT = "Arial"
HEAD = PatternFill("solid", fgColor="1F2937")
INPUT = PatternFill("solid", fgColor="FFF7CC")
LINE = Border(bottom=Side(style="thin", color="D1D5DB"))


def table(ws, headers, rows, widths, editable):
    ws.append(headers)
    for row in rows:
        ws.append(row)
    for i, width in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = width
    for cell in ws[1]:
        cell.font, cell.fill = Font(name=FONT, bold=True, color="FFFFFF"), HEAD
        cell.alignment = Alignment(wrap_text=True, vertical="center")
    for line in ws.iter_rows(min_row=2):
        for cell in line:
            text = str(cell.value or "")
            arabic = any("\u0600" <= ch <= "\u06ff" for ch in text[:40])
            cell.font, cell.border = Font(name=FONT, size=10), LINE
            cell.alignment = Alignment(wrap_text=True, vertical="top", horizontal="right" if arabic else "left",
                                       readingOrder=2 if arabic else 0)
            if cell.column in editable:
                cell.fill = INPUT
    decision = get_column_letter(editable[0])
    last = len(rows) + 1
    dv = DataValidation(type="list", formula1=f'"{",".join(CHOICES)}"', allow_blank=True)
    dv.error, dv.errorTitle, dv.showErrorMessage = "Choisissez Valider, Corriger ou Rejeter.", "Décision", True
    ws.add_data_validation(dv)
    dv.add(f"{decision}2:{decision}{last}")
    for choice, color in zip(CHOICES, ("D1FAE5", "FEF3C7", "FEE2E2")):
        ws.conditional_formatting.add(f"{decision}2:{decision}{last}",
                                      FormulaRule(formula=[f'${decision}2="{choice}"'], fill=PatternFill("solid", bgColor=color)))
    ws.freeze_panes = "C2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{last}"
    ws.page_setup.orientation, ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = "landscape", 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "1:1"
    return last


def main():
    texts = {}
    editions = {c["sigle"]: c for c in json.loads((RAW / "codes.json").read_text(encoding="utf-8"))}
    for a in load_all_articles(RAW, include_repealed=True):
        if a["langue"] == "fr" or (a["code"], a["article"]) not in texts:
            texts[(a["code"], a["article"])] = a["texte"]
    changed, repealed = load_modifications(RAW), repealed_articles(RAW)
    faq = []
    for r in load_jsonl(RAW / "A6_faq_juridique_brouillon.jsonl"):
        key = f"{r['code']}-{r['article']}"
        law = later_law(changed, key, editions[r["code"]]["edition_fr"])
        alert = "Article ABROGÉ : fiche retirée de la recherche" if key in repealed else \
            f"Article changé par la {law['loi_fr']}" if law else ""
        faq.append([r["id"], r["theme"], r["question"], r["reponse"], f"{code_name(r['code'])}, art. {r['article']}",
                    texts.get((r["code"], r["article"]), "(texte introuvable)"), alert, None, None, None])
    glossary = json.loads((ROOT / "ia/data/glossaire_ar_fr.json").read_text(encoding="utf-8"))
    words = []
    for n, entry in enumerate(glossary["entries"], 1):
        words.append([n, " ، ".join(entry["ar"]), " / ".join(entry["fr"]), None, None, None])
    points = []
    for law in json.loads((RAW / "modifications.json").read_text(encoding="utf-8")):
        if law["date"] < editions[law["code"]]["edition_fr"]:
            continue  # déjà dans l'édition française
        name, detail = code_name(law["code"]), []
        for field, label in (("abroges", "abrogés"), ("remplaces", "remplacés"), ("partiels", "modifiés en partie"),
                             ("nouveaux_absents", "nouveaux, absents de la plateforme")):
            if law[field]:
                detail.append(f"{label} : {', '.join(law[field])}")
        points.append([f"{name} : {law['sujet']}", f"{law['loi_fr'].capitalize()}. " + " ; ".join(detail) + ".",
                       law["url"], None, None, None])
    for c in json.loads((RAW / "corrections.json").read_text(encoding="utf-8")):
        code, num = c["id"].split("-", 1)
        points.append([f"{code_name(code)}, art. {num}", c["motif"], "ia/data/raw/corrections.json", None, None, None])
    outdated = {"fr": [], "ar": []}
    for name in ("articles_fr_ajouts.jsonl", "articles_ar.jsonl"):
        for r in load_jsonl(RAW / name):
            if r.get("a_jour") is False:
                outdated[r["langue"]].append(f"{r['code']} {r['article']}")
    points += [
        ["Éditions d'âge différent", "Le texte arabe du Code des obligations date de 2010 (français : 2023) et le texte français du Code pénal "
         "de 2012 (arabe : 2019). Un texte est masqué quand l'autre langue cite une loi plus récente. Masqués en français : "
         f"{', '.join(outdated['fr'])}. Masqués en arabe : {', '.join(outdated['ar'])}. Une modification que l'éditeur n'a pas "
         "signalée en note n'est pas détectée. En connaissez-vous ?", "", None, None, None],
        ["Exhaustivité des lois récentes", "Les lois ci-dessus ont été trouvées par recherche sur le web en décembre 2026 : la liste "
         "n'est pas garantie complète. Y a-t-il d'autres lois postérieures à l'édition de chaque code ?", "", None, None, None],
        ["Réutilisation des textes", "Les PDF de l'IORT portent la mention « Tous droits réservés ». Une publication en ligne est-elle permise ?",
         "", None, None, None]]

    wb = Workbook()
    guide = wb.active
    guide.title = "Mode d'emploi"
    sheets = [
        ("FAQ", ["N°", "Thème", "Question", "Réponse proposée", "Article cité", "Texte de l'article", "Alerte", "Décision",
                 "Réponse corrigée", "Commentaire"], faq, [10, 13, 34, 48, 24, 60, 24, 12, 48, 30], (8, 9, 10), "H"),
        ("Glossaire", ["N°", "Mots arabes reconnus", "Termes français cherchés", "Décision", "Correction", "Commentaire"],
         words, [6, 48, 48, 12, 40, 30], (4, 5, 6), "D"),
        ("Points juridiques", ["Sujet", "Constat", "Source", "Décision", "Correction", "Commentaire"],
         points, [34, 80, 44, 12, 40, 30], (4, 5, 6), "D")]
    lasts = {}
    for name, headers, rows, widths, editable, col in sheets:
        lasts[name] = (table(wb.create_sheet(name), headers, rows, widths, editable), col)

    lines = [("Qanoun-AI : validation par un juriste", True),
             ("Plateforme étudiante d'information sur le droit tunisien. Rien de ce fichier n'a encore été relu par un juriste.", False),
             ("", False), ("Ce que vous remplissez", True),
             ("Les colonnes jaunes seulement. Décision : Valider, Corriger ou Rejeter (liste déroulante).", False),
             ("Si vous choisissez Corriger, écrivez la bonne version dans la colonne suivante.", False),
             ("La FAQ n'est jamais montrée aux utilisateurs : elle oriente la recherche vers l'article cité.", False),
             ("", False), ("Exemple", True),
             ("FAQ-002  |  Décision : Corriger  |  Réponse corrigée : « Dix-huit ans révolus, sauf autorisation spéciale du juge. »  |  "
              "Commentaire : préciser l'exception de l'article 5.", False), ("", False), ("Avancement", True)]
    for text, bold in lines:
        guide.append([text])
        guide.cell(guide.max_row, 1).font = Font(name=FONT, bold=bold, size=14 if guide.max_row == 1 else 11)
        guide.cell(guide.max_row, 1).alignment = Alignment(wrap_text=False)
    guide.append(["Feuille", "Lignes", *CHOICES, "Reste à relire"])
    head = guide.max_row
    for name, (last, col) in lasts.items():
        r = guide.max_row + 1
        zone = f"'{name}'!${col}$2:${col}${last}"
        guide.append([name, f"=COUNTA('{name}'!$A$2:$A${last})", *[f'=COUNTIF({zone},"{c}")' for c in CHOICES], f"=B{r}-SUM(C{r}:E{r})"])
    for row in guide.iter_rows(min_row=head, max_col=6):
        for cell in row:
            cell.font = Font(name=FONT, bold=cell.row == head, color="FFFFFF" if cell.row == head else "000000")
            cell.border = LINE
            if cell.row == head:
                cell.fill = HEAD
    guide.column_dimensions["A"].width = 24
    for col in "BCDEF":
        guide.column_dimensions[col].width = 14
    guide.sheet_view.showGridLines = False
    guide.page_setup.orientation, guide.page_setup.fitToWidth, guide.page_setup.fitToHeight = "landscape", 1, 0
    guide.sheet_properties.pageSetUpPr.fitToPage = True
    OUT.parent.mkdir(exist_ok=True)
    wb.save(OUT)
    print(f"{OUT.relative_to(ROOT)} : {len(faq)} questions, {len(words)} entrées de glossaire, {len(points)} points juridiques")


if __name__ == "__main__":
    main()
