"""Construit l'index de recherche dans data/index.

    python scripts/ingest.py                  # mots-clés + vecteurs e5 (télécharge ~470 Mo la première fois)
    python scripts/ingest.py --sans-vecteurs  # mots-clés seuls : quelques secondes, rien à télécharger
"""
import argparse
import pickle
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from config import EMBEDDING_MODEL, INDEX_DIR, MAX_CHUNK_CHARS, RAW_DIR  # noqa: E402
from src.bm25 import BM25  # noqa: E402
from src.chunker import chunk_all, index_text  # noqa: E402
from src.data_loader import load_all_articles, load_faq  # noqa: E402


def build(index_dir: Path = INDEX_DIR, raw_dir: Path = RAW_DIR, vectors: bool = True) -> int:
    articles = load_all_articles(raw_dir)
    faq = load_faq(raw_dir)
    arabic = sum(a["langue"] == "ar" for a in articles)
    print(f"[1/3] {len(articles) - arabic} textes français, {arabic} textes arabes, {len(faq)} questions de FAQ")
    chunks = chunk_all(articles, faq, max_chars=MAX_CHUNK_CHARS)
    if not chunks:
        raise SystemExit("ERREUR : aucun texte trouvé dans data/raw.")
    ids = [c["chunk_id"] for c in chunks]
    documents = [c["texte"] for c in chunks]
    metadatas = [{k: v for k, v in c.items() if k != "texte"} for c in chunks]
    indexed = [index_text(c) for c in chunks]

    index_dir.mkdir(parents=True, exist_ok=True)
    with open(index_dir / "documents.pkl", "wb") as f:
        pickle.dump({"ids": ids, "documents": documents, "metadatas": metadatas}, f)
    bm25 = BM25().fit(indexed)
    with open(index_dir / "bm25.pkl", "wb") as f:
        pickle.dump(bm25, f)
    print(f"[2/3] index par mots-clés : {len(chunks)} passages, {len(bm25.vocab)} racines")

    shutil.rmtree(index_dir / "vector_store", ignore_errors=True)  # des vecteurs d'un ancien découpage seraient faux
    if not vectors:
        print("[3/3] vecteurs : non demandés (recherche par mots-clés seule)")
        return len(chunks)
    from src.embedder import Embedder
    from src.vector_store import VectorStore

    print("[3/3] vecteurs e5 (plusieurs minutes sur processeur)…")
    embeddings = Embedder(EMBEDDING_MODEL).encode_passages(indexed)
    store = VectorStore(dim=embeddings.shape[1])
    store.add(ids=ids, embeddings=embeddings, documents=documents, metadatas=metadatas)
    store.save(index_dir / "vector_store")
    print(f"      {embeddings.shape[0]} vecteurs de dimension {embeddings.shape[1]}")
    return len(chunks)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sans-vecteurs", action="store_true")
    args = parser.parse_args()
    build(vectors=not args.sans_vecteurs)
    print(f"Index enregistré dans {INDEX_DIR}")
