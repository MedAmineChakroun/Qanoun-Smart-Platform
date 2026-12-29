"""Mesure la qualité de la recherche avec l'index RÉEL (mots-clés seuls, ou hybride si les vecteurs existent).

    python scripts/eval_selection.py                      # 3, 4 et 5 articles
    python scripts/eval_selection.py --max-articles 4

171 questions de la FAQ (français) + 48 traduites en arabe. Pour ne pas tricher, l'entrée de FAQ qui contient la
question posée est retirée de la recherche. Hit@k = l'article attendu est parmi les k premiers.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from config import EMBEDDING_MODEL, INDEX_DIR, RAW_DIR  # noqa: E402
from src.data_loader import load_faq, normalize_num  # noqa: E402
from src.pipeline import RAGPipeline  # noqa: E402
from src.source_select import article_key  # noqa: E402


def questions():
    faq = load_faq(RAW_DIR)
    french = [(f["question"], f["ref_code"], f["ref_article"], f"FAQ-{i}") for i, f in enumerate(faq)]
    golden = json.loads((ROOT / "data" / "golden_set_ar.json").read_text(encoding="utf-8"))
    arabic = [(x["question_ar"], x["expected_code"], normalize_num(x["expected_article"]), f"FAQ-{x['faq_index']}")
              for x in golden]
    return french, arabic


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--max-articles", type=int, nargs="+", default=[3, 4, 5])
    args = parser.parse_args()
    pipe = RAGPipeline(INDEX_DIR, embedding_model=EMBEDDING_MODEL)
    print(f"Recherche : {pipe.mode['recherche']}")
    for label, items in zip(("français", "arabe"), questions()):
        for n in args.max_articles:
            hits, chars = [0, 0, 0], 0
            for question, code, article, own in items:
                sources = pipe.retrieve(question, max_articles=n, exclude=own)
                keys = [article_key(s["metadata"]) for s in sources]
                gold = (code.upper(), article.lower())
                hits = [h + (gold in keys[:k]) for h, k in zip(hits, (1, 3, n))]
                chars += sum(len(s["texte"]) for s in sources)
            total = len(items)
            print(f"{label:9s} {total:3d} questions, {n} articles : Hit@1 {hits[0] / total:4.0%}  Hit@3 {hits[1] / total:4.0%}"
                  f"  Hit@{n} {hits[2] / total:4.0%}  contexte {chars / total:5.0f} caractères")


if __name__ == "__main__":
    main()
