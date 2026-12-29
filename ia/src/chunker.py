import re


def _split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?؟])\s+", text)
    return [p.strip() for p in parts if p.strip()]


def chunk_article(article: dict, max_chars: int = 1500) -> list[dict]:
    text = article["texte"]
    prefix = f"{article['code']}-{article['article']}" + ("-ar" if article["langue"] == "ar" else "")
    base_meta = {
        "titres": article.get("titres", ""),
        "code": article["code"],
        "article": article["article"],
        "langue": article["langue"],
        "source": article.get("source", ""),
        "source_file": article.get("source_file", ""),
        "type": "article",
        "modif": article.get("modif"),   # loi postérieure qui a changé cet article (voir data/raw/modifications.json)
    }

    if len(text) <= max_chars:
        return [{
            **base_meta,
            "chunk_id": f"{prefix}-0",
            "texte": text,
        }]

    paragraphs = [p.strip() for p in text.split("\n") if p.strip()]
    if len(paragraphs) <= 1:
        paragraphs = _split_sentences(text)

    chunks, current, idx = [], "", 0
    for p in paragraphs:
        if len(current) + len(p) + 1 > max_chars and current:
            chunks.append({
                **base_meta,
                "chunk_id": f"{prefix}-{idx}",
                "texte": current.strip(),
            })
            idx += 1
            current = p
        else:
            current = (current + "\n" + p) if current else p

    if current.strip():
        chunks.append({
            **base_meta,
            "chunk_id": f"{prefix}-{idx}",
            "texte": current.strip(),
        })
    return chunks


def chunk_faq_item(item: dict, idx: int) -> dict:
    """Entrée de FAQ. `ref_code` / `ref_article` = l'article de loi qu'elle cite : à la recherche, une FAQ
    sert de pointeur vers cet article (voir source_select.py) ; elle n'est jamais citée elle-même
    (c'est un brouillon non validé, et « [FAQ, art. 12] » n'a pas de sens pour l'utilisateur)."""
    return {
        "chunk_id": f"FAQ-{idx}",
        "code": "FAQ",
        "article": str(idx),
        "ref_code": str(item.get("ref_code", "")),
        "ref_article": str(item.get("ref_article", "")),
        "langue": item.get("langue", "fr"),
        "source": "FAQ",
        "source_file": "A6_faq_juridique_brouillon",
        "type": "faq",
        "texte": f"Question: {item['question']}\nRéponse: {item['answer']}",
    }


def chunk_all(articles: list[dict], faq: list[dict], max_chars: int = 1500) -> list[dict]:
    chunks = []
    for a in articles:
        chunks.extend(chunk_article(a, max_chars))
    for i, f in enumerate(faq):
        chunks.append(chunk_faq_item(f, i))

    # déduplication par chunk_id
    seen = set()
    unique = []
    for c in chunks:
        if c["chunk_id"] in seen:
            continue
        seen.add(c["chunk_id"])
        unique.append(c)
    return unique


def index_text(chunk: dict) -> str:
    """Texte donné au BM25 et aux embeddings : les titres (livre, chapitre…) situent l'article, puis son texte."""
    titles = chunk.get("titres", "")
    return f"{titles}\n{chunk['texte']}" if titles else chunk["texte"]
