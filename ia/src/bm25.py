import math
from collections import Counter
import numpy as np
from .tokenizer_ar import tokenize


class BM25:
    """BM25Okapi implémenté à la main."""

    def __init__(self, k1: float = 1.5, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self.doc_freqs: list[Counter] = []
        self.doc_lengths: list[int] = []
        self.avgdl: float = 0.0
        self.idf: dict[str, float] = {}
        self.num_docs: int = 0
        self.vocab: set[str] = set()

    def fit(self, documents: list[str]) -> "BM25":
        self.num_docs = len(documents)
        self.doc_freqs = []
        self.doc_lengths = []
        df_counter: Counter = Counter()

        for doc in documents:
            tokens = tokenize(doc)
            tf = Counter(tokens)
            self.doc_freqs.append(tf)
            self.doc_lengths.append(len(tokens))
            for t in tf:
                df_counter[t] += 1

        total_len = sum(self.doc_lengths) or 1
        self.avgdl = total_len / self.num_docs
        self.vocab = set(df_counter.keys())

        for term, df in df_counter.items():
            self.idf[term] = math.log(
                (self.num_docs - df + 0.5) / (df + 0.5) + 1.0
            )
        return self

    def _postings(self, term: str) -> list[tuple[int, int]]:
        """[(document, fréquence)] pour un mot ; l'index inversé est construit au premier appel."""
        if not getattr(self, "postings", None):
            self.postings: dict[str, list[tuple[int, int]]] = {}
            for i, counter in enumerate(self.doc_freqs):
                for t, tf in counter.items():
                    self.postings.setdefault(t, []).append((i, tf))
        return self.postings.get(term, [])

    def get_scores(self, query: str) -> np.ndarray:
        q_tokens = tokenize(query)
        scores = np.zeros(self.num_docs, dtype=np.float32)

        for term in q_tokens:
            idf = self.idf.get(term)
            if idf is None:
                continue
            for i, tf in self._postings(term):
                dl = self.doc_lengths[i]
                denom = tf + self.k1 * (1 - self.b + self.b * dl / self.avgdl)
                scores[i] += idf * (tf * (self.k1 + 1)) / denom
        return scores

    def top_k(self, query: str, k: int = 20, among: np.ndarray | None = None) -> list[tuple[int, float]]:
        """`among` : masque booléen des documents autorisés."""
        scores = self.get_scores(query)
        if among is not None:
            scores = np.where(among, scores, 0.0)
        if len(scores) == 0:
            return []
        k = min(k, len(scores))
        idx = np.argpartition(-scores, k - 1)[:k]
        idx = sorted(idx, key=lambda i: scores[i], reverse=True)
        return [(int(i), float(scores[i])) for i in idx if scores[i] > 0]
