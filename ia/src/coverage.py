"""Couverture : quelle part des notions de la question se trouve dans un article ?

Sert à deux choses :
  - reclasser les candidats (un article qui contient « peine » ET « vol » passe avant celui qui répète « peine ») ;
  - refuser une question hors sujet : si aucun article ne couvre assez la question, on répond « je ne trouve pas »
    au lieu de citer des articles au hasard (seuil mesuré par scripts/calibrer_seuil.py).
Chaque notion a ses formes françaises ET arabes : la mesure est la même quelle que soit la langue de l'article.
"""
from __future__ import annotations

import math

from .query_expand import Group, load_glossary
from .tokenizer_ar import tokenize


def _alternatives(group: Group) -> list[frozenset[str]]:
    """Chaque forme devient un ensemble de racines (« capital social » -> {capital, social} : toutes exigées)."""
    out = []
    for form in [*group.fr, *group.ar]:
        stems = frozenset(tokenize(form))
        if stems and stems not in out:
            out.append(stems)
    return out


class Coverage:
    def __init__(self, bm25):
        self.docs = bm25.doc_freqs          # racines de chaque chunk
        self.total = max(1, len(self.docs))
        self.postings: dict[str, set[int]] = {}
        for i, tf in enumerate(self.docs):
            for term in tf:
                self.postings.setdefault(term, set()).add(i)

    def _matches(self, alternatives: list[frozenset[str]]) -> set[int]:
        found: set[int] = set()
        for stems in alternatives:
            sets = [self.postings.get(s, set()) for s in stems]
            if all(sets):
                found |= set.intersection(*sets)
        return found

    def prepare(self, question: str) -> list[tuple[float, set[int]]]:
        """[(poids de la notion, chunks qui la contiennent)] ; une notion rare pèse plus qu'une notion courante."""
        out = []
        for group in load_glossary().analyze(question).groups:
            alternatives = _alternatives(group)
            if not alternatives:
                continue
            docs = self._matches(alternatives)
            out.append((math.log(1 + self.total / (1 + len(docs))), docs))
        return out

    @staticmethod
    def score(prepared: list[tuple[float, set[int]]], chunk_index: int) -> float:
        """Entre 0 et 1."""
        weight = sum(w for w, _ in prepared)
        if not weight:
            return 0.0
        return sum(w for w, docs in prepared if chunk_index in docs) / weight
