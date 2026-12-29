"""Contrôle d'une réponse rédigée : elle ne doit citer que des articles qui ont été donnés au modèle.

Un modèle de langue peut inventer un numéro d'article. Une réponse sans article cité, ou qui en cite un absent des
textes fournis, n'est pas montrée : l'utilisateur reçoit les articles eux-mêmes.
"""
import re

from .prompt import CODE_NAMES

_SUFFIX = {"مكرر": "bis", "ثالثا": "ter", "رابعا": "quater", "خامسا": "quinquies", "سادسا": "sexies", "سابعا": "septies"}
_NUM = r"\d+(?:\s*[-–]?\s*(?:bis|ter|quater|quinquies|sexies|septies|مكرر|ثالثا|رابعا|خامسا|سادسا|سابعا)\b|-\d+)?"
_CITATION = re.compile(rf"(?:\barticles?\b|\barts?\b\.?|الفصول|الفصلين|الفصلان|(?:ال|لل|بال)?فصل)\s*(?:n°\s*)?"
                       rf"({_NUM}(?:\s*(?:,|،|et|ou|à|و|أو|إلى)\s*{_NUM})*)", re.I)
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def _normalize(number: str) -> str:
    """« 14 ter », « 14-ter », « 14 ثالثا » -> « 14-ter »."""
    number = number.strip().lower()
    for arabic, latin in _SUFFIX.items():
        number = number.replace(arabic, latin)
    return re.sub(r"\s*[-–]?\s*([a-z]+)$", r"-\1", number)


def _code_before(answer: str, start: int) -> str | None:
    """Code nommé juste avant l'article : « [Code du travail, art. 5] », « مجلة الشغل، الفصل 5 »."""
    before = answer[max(0, start - 70):start]
    found = [(before.rfind(name), len(name), code) for code, names in CODE_NAMES.items() for name in names if name in before]
    if not found:
        return None
    position, length, code = max(found)
    # une autre phrase ou une autre citation entre les deux : le code ne se rapporte pas à cet article
    return None if re.search(r"[\].;\n]", before[position + length:]) else code


def citations(answer: str) -> list[tuple[str | None, str]]:
    """[(code ou None, numéro)] dans l'ordre du texte."""
    answer = answer.translate(_DIGITS)
    return [(_code_before(answer, match.start()), _normalize(number))
            for match in _CITATION.finditer(answer) for number in re.findall(_NUM, match.group(1), re.I)]


def check_citations(answer: str, sources: list[dict]) -> tuple[list[dict], list[str]]:
    """(sources réellement citées, dans l'ordre de la réponse ; numéros cités mais absents des textes fournis)."""
    cited, unknown = [], []
    # un article fourni peut renvoyer à un autre (« … prévues à l'article 14 ») : le modèle a le droit de le répéter
    mentioned = {number.split("-")[0] for s in sources for _, number in citations(s["texte"])}
    for code, number in citations(answer):
        same = [s for s in sources if str(s["metadata"].get("article", "")).lower() == number
                and (code is None or str(s["metadata"].get("code", "")).upper() == code)]
        if same:
            cited += [s for s in same[:1] if s not in cited]
        elif number.split("-")[0] not in mentioned:
            unknown.append(number)
    return cited, unknown


def is_refusal(answer: str) -> bool:
    """Le modèle dit que les articles ne répondent pas à la question."""
    return bool(re.search(r"je ne trouve pas de réponse|لا أجد إجابة", answer[:250], re.I)) and not citations(answer)


_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_NUMBER = re.compile(r"(?<![\d.,])(?:\+?216[\s.-]?)?\d{2}[\s.-]?\d{3}[\s.-]?\d{3}(?!\d)(?!\s*(?:dinars?|dt|tnd|millimes?|دينار|مليم))", re.I)


def hide_personal_data(question: str, lang: str = "fr") -> str:
    """Avant un envoi sur Internet : adresses e-mail et numéros à huit chiffres (téléphone, carte d'identité) masqués."""
    email, number = ("[بريد إلكتروني]", "[رقم]") if lang == "ar" else ("[adresse e-mail]", "[numéro]")
    return _NUMBER.sub(number, _EMAIL.sub(email, question))


def without_personal_data(question: str) -> str:
    """Pour la recherche : un numéro de téléphone n'aide pas à trouver un article, et ferait passer la question pour hors sujet."""
    return _NUMBER.sub(" ", _EMAIL.sub(" ", question))
