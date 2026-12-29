"""Mesure le temps réel d'une réponse sur CET ordinateur, et compare plusieurs réglages du modèle.

    python scripts/mesurer_temps.py                 # réglages actuels
    python scripts/mesurer_temps.py --threads 4 6 8 # quel nombre de cœurs est le plus rapide ?
"""
import argparse
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from config import (ASK_MAX_ARTICLES, ASK_MAX_CHARS, EMBEDDING_MODEL, INDEX_DIR, LLM_GGUF_PATH,  # noqa: E402
                    LLM_GPU_LAYERS, LLM_N_THREADS, SEUIL_COUVERTURE)
from src.pipeline import RAGPipeline  # noqa: E402

QUESTIONS = ["Quel est le délai de préavis en cas de licenciement ?", "À quel âge peut-on se marier ?", "ما هي عقوبة السرقة؟"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--threads", type=int, nargs="+", default=[LLM_N_THREADS])
    args = parser.parse_args()
    print(f"{os.cpu_count()} cœurs logiques, {ASK_MAX_ARTICLES} articles au plus")
    for threads in args.threads:
        pipe = RAGPipeline(INDEX_DIR, EMBEDDING_MODEL, LLM_GGUF_PATH, threads, LLM_GPU_LAYERS,
                           ASK_MAX_ARTICLES, ASK_MAX_CHARS, SEUIL_COUVERTURE)
        pipe.ask("mariage")  # premier appel plus lent : non compté
        for question in QUESTIONS:
            start = time.perf_counter()
            result = pipe.ask(question)
            print(f"  {threads} fils | {time.perf_counter() - start:6.2f} s | {result['mode']:9s} | {question}")


if __name__ == "__main__":
    main()
