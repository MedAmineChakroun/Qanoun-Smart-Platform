"""Aide à choisir SEUIL_COUVERTURE : combien de vraies questions refusées à tort, combien de hors sujet refusés ?

    python scripts/calibrer_seuil.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

from config import EMBEDDING_MODEL, INDEX_DIR, SEUIL_COUVERTURE  # noqa: E402
from eval_selection import questions  # noqa: E402
from src.pipeline import RAGPipeline  # noqa: E402


def main():
    pipe = RAGPipeline(INDEX_DIR, embedding_model=EMBEDDING_MODEL)

    def best(question, own=None):
        return max((s["couverture"] or 0.0 for s in pipe.retrieve(question, exclude=own)), default=0.0)

    french, arabic = questions()
    real = [best(q, own) for q, _, _, own in french + arabic]
    off = [best(q) for q in json.loads((ROOT / "data" / "hors_sujet.json").read_text(encoding="utf-8"))]
    print(f"{len(real)} vraies questions, {len(off)} questions hors sujet. Seuil actuel : {SEUIL_COUVERTURE}")
    print("seuil   vraies questions refusées à tort   hors sujet refusés")
    for step in range(30, 62, 4):
        t = step / 100
        print(f"{t:.2f}    {sum(x < t for x in real) / len(real):6.1%}{'':28s}{sum(x < t for x in off) / len(off):6.0%}")


if __name__ == "__main__":
    main()
