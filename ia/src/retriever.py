"""Recherche des articles : mots-clés (français + arabe), sens (e5, si disponible), puis reclassement.

Réglages choisis sur 171 questions en français et 48 en arabe (scripts/eval_selection.py) :
  - question arabe : trois listes BM25 (mots arabes / termes français du glossaire / les deux) ;
  - question française : une liste BM25, plus une liste limitée aux articles qui n'ont qu'un texte arabe ;
  - fusion RRF par ARTICLE, puis bonus de couverture (part des notions de la question présentes dans l'article).
"""
from collections import defaultdict

import numpy as np

from .bm25 import BM25
from .coverage import Coverage
from .query_expand import contains_arabic, expand_for_bm25, load_glossary
from .source_select import article_key, faq_target
from .tokenizer_ar import tokenize

RRF_K = 60
COVERAGE_WEIGHT = 2.0
FRENCH_TEXT_BONUS = 0.1  # question en français : à pertinence égale, un article lisible en français passe devant
DEPTH = 60  # articles gardés avant le reclassement
ARABIC_ONLY_DEPTH = 10  # question en français : passages ajoutés parmi les articles qui n'ont qu'un texte arabe


class HybridRetriever:
    def __init__(self, ids: list[str], documents: list[str], metadatas: list[dict], bm25: BM25,
                 article_index: dict, vector_store=None, embedder=None):
        self.ids, self.documents, self.metadatas = ids, documents, metadatas
        self.bm25 = bm25
        self.article_index = article_index
        self.vector_store = vector_store
        self.embedder = embedder
        self.coverage = Coverage(bm25)
        langs = self.langs = defaultdict(set)
        for meta in metadatas:
            if meta.get("type") == "article":
                langs[article_key(meta)].add(meta["langue"])
        # passages des articles qui n'ont qu'un texte arabe
        self.arabic_only = np.array([meta.get("type") == "article" and langs[article_key(meta)] == {"ar"}
                                     for meta in metadatas], dtype=bool)

    def _lists(self, query: str) -> list[list[int]]:
        if contains_arabic(query):
            expanded = expand_for_bm25(query, vocab=self.bm25.vocab, tokenize=tokenize)
            queries = [query, expanded[len(query):], expanded]
            lists = [[i for i, _ in self.bm25.top_k(q, 60)] for q in queries if q.strip()]
        else:
            groups = load_glossary().analyze(query).groups
            synonyms = " ".join(form for g in groups for form in g.fr[1:])  # mots de la loi : « héritage » -> « succession »
            lists = [[i for i, _ in self.bm25.top_k(f"{query} {synonyms}", 60)]]
            arabic = " ".join(w for g in groups for w in g.ar)
            if arabic and self.arabic_only.any():
                lists.append([i for i, _ in self.bm25.top_k(arabic, ARABIC_ONLY_DEPTH, among=self.arabic_only)])
        if self.vector_store is not None and self.embedder is not None:
            lists.append([i for i, _ in self.vector_store.search(self.embedder.encode_query(query), k=60)])
        return lists

    def _key(self, index: int):
        meta = self.metadatas[index]
        return faq_target(meta) if meta.get("type") == "faq" else article_key(meta)

    def search(self, query: str, exclude: str | None = None) -> list[dict]:
        """Chunks triés par pertinence de leur ARTICLE. `exclude` : chunk ignoré (sert à l'évaluation)."""
        scores: dict = defaultdict(float)
        found: dict = defaultdict(dict)
        members: dict = defaultdict(dict)
        for number, hits in enumerate(self._lists(query)):
            rank, seen = 0, set()
            for index in hits:
                key = self._key(index)
                if self.ids[index] == exclude or key is None:
                    continue
                members[key][index] = None
                if key not in seen:
                    seen.add(key)
                    rank += 1
                    found[key][number] = (RRF_K + 1) / (RRF_K + rank)  # 1 pour le premier, puis décroît

        arabic = contains_arabic(query)
        for key, points in found.items():
            # Question arabe, article en une seule langue : il ne peut pas être dans la liste de l'autre langue,
            # sa place dans sa propre langue compte donc deux fois.
            if arabic and len(self.langs[key]) == 1 and len({0, 1} & set(points)) == 1:
                points = {0: 0.0, 1: 0.0, **points}
                points[0] = points[1] = max(points[0], points[1])
            scores[key] = sum(points.values())

        prepared = self.coverage.prepare(query)
        french = not arabic
        ranked = []
        for key in sorted(scores, key=scores.get, reverse=True)[:DEPTH]:
            known = self.article_index.get(key, [])
            chunks = [c["order"] for c in known] or list(members[key])
            readable = french and any(c["metadata"]["langue"] == "fr" for c in known)
            covered = max((self.coverage.score(prepared, i) for i in chunks), default=0.0)
            ranked.append((scores[key] + COVERAGE_WEIGHT * covered + FRENCH_TEXT_BONUS * readable, covered, key))
        ranked.sort(key=lambda item: -item[0])

        return [
            {"index": i, "chunk_id": self.ids[i], "texte": self.documents[i], "metadata": self.metadatas[i],
             "rrf_score": score, "couverture": covered}
            for score, covered, key in ranked
            for i in members[key]
        ]
