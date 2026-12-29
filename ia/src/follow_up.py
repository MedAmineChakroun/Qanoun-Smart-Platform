"""Conversation suivie : « et avec l'accord du juge ? » se comprend avec la question précédente."""
import re

# Début de phrase ou mots qui renvoient à ce qui a été dit juste avant. Une question complète n'en contient pas.
_FR = re.compile(r"^\s*(?:et|mais|donc|alors|sinon|aussi|même|pourquoi|comment ça|ah|ok|d'accord|oui|non)\b"
                 r"|\b(?:dans ce cas|ce cas|cela|ça|celui-ci|celle-ci|ceux-ci|ce délai|cette peine|cette règle|cet article|cet âge|ce montant"
                 r"|explique|expliquez|reformule|reformulez|plus simple|plus simplement|précise|précisez|résume|résumez|un exemple)\b", re.I)
_AR = re.compile(r"^\s*(?:و|ف)?(?:ماذا|إذا|لماذا|لكن|لو|هل (?:هذا|هذه|ذلك))|^\s*و(?!قت|ثيق|فاة|صي|راث|كيل|كال|لاية|لادة|زار|رقة|عد|ديعة|زن|ظيف)"
                 r"|(?:في هذه الحالة|ذلك|هذه القاعدة|هذا الفصل|اشرح|وضح|وضّح|بشكل أبسط|لخص|لخّص|مثال)")


def is_follow_up(question: str) -> bool:
    """La question dépend-elle de la précédente ? (à la forme de la phrase)"""
    return bool(_FR.search(question) or _AR.search(question))


def search_text(question: str, history: list[dict]) -> str:
    """Question complétée par la précédente (et celle d'avant, si la précédente en dépendait déjà)."""
    parts = [question]
    for turn in reversed(history):
        parts.insert(0, turn["question"])
        if not is_follow_up(turn["question"]):
            break
    return " ".join(parts)
