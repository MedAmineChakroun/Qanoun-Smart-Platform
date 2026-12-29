"""Pose une question au modèle réglé dans ia/.env et montre sa réponse. Utilisé par 6-reponses.bat.

    python scripts/essayer_reponse.py ["Votre question"]
"""
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from config import (GEMINI_API_KEY, GEMINI_MODELES, INDEX_DIR, LLM_FOURNISSEUR, OLLAMA_MODELE, OLLAMA_URL,  # noqa: E402
                    SEUIL_COUVERTURE)
from src.llm import ModelError, make_llm  # noqa: E402
from src.pipeline import RAGPipeline  # noqa: E402


def main() -> int:
    question = " ".join(sys.argv[1:]) or "À partir de quel âge peut-on se marier en Tunisie ?"
    try:
        llm = make_llm(LLM_FOURNISSEUR, GEMINI_API_KEY, GEMINI_MODELES, OLLAMA_MODELE, OLLAMA_URL)
    except ModelError as error:
        print(f"ERREUR : {error}")
        return 1
    if llm is None:
        print("ERREUR : aucun modèle n'est réglé (6-reponses.bat).")
        return 1
    pipe = RAGPipeline(INDEX_DIR, min_coverage=SEUIL_COUVERTURE, llm=llm)
    start = time.perf_counter()
    result = pipe.ask(question)
    if result["mode"] != "redige":
        print(f"ERREUR : {pipe.last_error or 'les textes ne répondent pas à cette question'}")
        return 1
    print(f"\nQuestion : {question}\n\n{result['answer']}\n")
    print(f"({time.perf_counter() - start:.0f} s, modèle {llm.name})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
