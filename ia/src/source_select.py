"""Choix des sources données au modèle et affichées à l'utilisateur.

Le retriever renvoie des « chunks » ; l'utilisateur et le modèle ont besoin d'ARTICLES. Règles :
  1. une entrée de FAQ (brouillon non validé) n'est jamais citée : elle désigne l'article de loi qu'elle
     référence, et c'est le texte de cet article qui est donné (si l'article est introuvable, l'entrée saute) ;
  2. une source = un article : ses chunks sont fusionnés dans l'ordre du texte ;
  3. le texte est donné dans la LANGUE DE LA QUESTION s'il existe (arabe officiel ou français), sinon dans l'autre ;
  4. au plus `max_articles` articles et `max_chars` caractères (le meilleur article est toujours gardé).
"""
from __future__ import annotations

from collections import OrderedDict

DEFAULT_MAX_ARTICLES = 4
DEFAULT_MAX_CHARS = 3200
WHOLE_ARTICLE_CHARS = 1500  # taille maximale reprise d'un article dont aucun passage n'a été retrouvé directement


def article_key(meta: dict) -> tuple[str, str]:
    return (str(meta.get("code", "")).strip().upper(), str(meta.get("article", "")).strip().lower())


def faq_target(meta: dict) -> tuple[str, str] | None:
    """Article de loi auquel une entrée de FAQ renvoie, ou None si la FAQ ne le dit pas."""
    code = str(meta.get("ref_code", "")).strip()
    article = str(meta.get("ref_article", "")).strip()
    if not code or not article:
        return None
    return (code.upper(), article.lower())


def chunk_lang(meta: dict) -> str:
    return "ar" if str(meta.get("langue", "fr")).lower() == "ar" else "fr"


def build_article_index(ids: list[str], documents: list[str], metadatas: list[dict]) -> dict:
    """(code, article) -> [{chunk_id, texte, metadata, order}] pour les articles de loi (pas la FAQ), deux langues."""
    index: dict[tuple[str, str], list[dict]] = {}
    for order, (cid, text, meta) in enumerate(zip(ids, documents, metadatas)):
        if meta.get("type", "article") != "article":
            continue
        index.setdefault(article_key(meta), []).append(
            {"chunk_id": cid, "texte": text, "metadata": meta, "order": order}
        )
    return index


def _pick_text(found: dict[int, dict], all_chunks: list[dict], lang: str) -> tuple[str, dict]:
    """Passages retrouvés dans la bonne langue, sinon début de l'article dans cette langue, sinon l'autre langue."""
    same = [found[o] for o in sorted(found) if chunk_lang(found[o]["metadata"]) == lang]
    if same:
        return "\n".join(c["texte"] for c in same), same[0]
    available = [c for c in all_chunks if chunk_lang(c["metadata"]) == lang]
    if available:
        return "\n".join(c["texte"] for c in available)[:WHOLE_ARTICLE_CHARS], available[0]
    if found:
        other = [found[o] for o in sorted(found)]
        return "\n".join(c["texte"] for c in other), other[0]
    return "\n".join(c["texte"] for c in all_chunks)[:WHOLE_ARTICLE_CHARS], all_chunks[0]


def _whole_text(all_chunks: list[dict], lang: str, limit: int) -> tuple[str, dict]:
    chunks = [c for c in all_chunks if chunk_lang(c["metadata"]) == lang] or all_chunks
    text = "\n".join(c["texte"] for c in chunks)
    return (text if len(text) <= limit else text[:limit].rstrip() + " […]"), chunks[0]


def select_sources(
    hits: list[dict],
    article_index: dict,
    max_articles: int = DEFAULT_MAX_ARTICLES,
    max_chars: int = DEFAULT_MAX_CHARS,
    lang: str = "fr",
    whole_chars: int | None = None,
) -> list[dict]:
    """hits : sortie du retriever (triée par score). Renvoie au plus max_articles sources, une par article.

    whole_chars : donne l'article en entier (jusqu'à cette longueur) et pas seulement les passages retrouvés."""
    grouped: "OrderedDict[tuple[str, str], dict]" = OrderedDict()
    for hit in hits:
        meta = hit["metadata"]
        score = hit.get("rrf_score", 0.0)
        if meta.get("type", "article") == "faq":
            key = faq_target(meta)
            if not key or key not in article_index:
                continue  # FAQ sans article retrouvable : on ne la cite pas
            grouped.setdefault(key, {"found": {}, "score": score, "via_faq": True, "cov": hit.get("couverture")})
            continue
        key = article_key(meta)
        entry = grouped.setdefault(key, {"found": {}, "score": score, "via_faq": False, "cov": hit.get("couverture")})
        entry["score"] = max(entry["score"], score)
        entry["via_faq"] = False
        order = hit.get("index")
        if order is None:
            order = len(entry["found"]) + 1_000_000
        entry["found"][order] = {"chunk_id": hit.get("chunk_id", ""), "texte": hit["texte"], "metadata": meta}

    selected: list[dict] = []
    used = 0
    for key, entry in grouped.items():
        chunks = article_index.get(key, [])
        text, first = _whole_text(chunks, lang, whole_chars) if whole_chars and chunks else _pick_text(entry["found"], chunks, lang)
        if selected and used + len(text) > max_chars:
            continue  # trop long pour le budget : on essaie l'article suivant (souvent plus court)
        meta = dict(first["metadata"])
        meta["type"] = "article"
        selected.append({"chunk_id": first["chunk_id"], "texte": text, "metadata": meta,
                         "rrf_score": entry["score"], "couverture": entry["cov"], "via_faq": entry["via_faq"]})
        used += len(text)
        if len(selected) >= max_articles:
            break
    return selected
