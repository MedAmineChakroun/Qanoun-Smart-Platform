import re
import unicodedata
from functools import lru_cache

_ARABIC_DIACRITICS = re.compile(r"[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED]")

_ARABIC_NORM = {
    "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا",
    "ى": "ي", "ئ": "ي", "ؤ": "و",
    "ة": "ه",
    "گ": "ك", "پ": "ب", "چ": "ج", "ژ": "ز", "ڤ": "ف",
}

FRENCH_STOPWORDS = {
    "le", "la", "les", "un", "une", "des", "du", "de", "d", "et", "ou",
    "a", "au", "aux", "en", "dans", "sur", "pour", "par", "avec", "sans",
    "ce", "cet", "cette", "ces", "il", "elle", "ils", "elles", "je", "tu",
    "nous", "vous", "on", "que", "qui", "quoi", "dont", "ou", "est", "sont",
    "etre", "avoir", "a", "ont", "ne", "pas", "plus", "moins", "se", "sa",
    "son", "ses", "leur", "leurs", "mon", "ma", "mes", "ton", "ta", "tes",
    "notre", "nos", "votre", "vos", "c", "l", "s", "n", "y", "qu",
}

ARABIC_STOPWORDS = {
    "في", "من", "على", "إلى", "عن", "مع", "هذا", "هذه", "هؤلاء",
    "ذلك", "تلك", "الذي", "التي", "الذين", "ما", "ماذا", "متى", "أين",
    "كيف", "لماذا", "هل", "هو", "هي", "هم", "هن", "أنا", "أنت", "نحن",
    "أنتم", "كان", "كانت", "يكون", "لا", "لم", "لن", "إن", "أن", "إذا",
    "قد", "و", "أو", "ثم", "بل", "لكن", "ب", "ل", "ك", "ف",
}


def strip_latin_accents(text: str) -> str:
    """é -> e, ç -> c, œ -> oe, apostrophes typographiques -> '. Sans cela, « préavis » est découpé
    en « pr » + « avis » et « résiliation » devient « siliation » (le motif [a-z0-9]+ s'arrête aux accents)."""
    text = text.replace("œ", "oe").replace("Œ", "OE").replace("’", "'").replace("‘", "'")
    decomposed = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def normalize_arabic(text: str) -> str:
    text = _ARABIC_DIACRITICS.sub("", text)
    text = unicodedata.normalize("NFKC", text)
    for src, dst in _ARABIC_NORM.items():
        text = text.replace(src, dst)
    return text


_ARABIC_STOP = {normalize_arabic(w) for w in ARABIC_STOPWORDS}
_AR_PREFIXES = ("وال", "بال", "كال", "فال", "ولل", "لل", "ال")
_AR_SUFFIXES = ("تها", "تهم", "ها", "هم", "ات", "ون", "ين", "ان", "ته", "ه", "ي")

try:  # racinisation française (Snowball) : licencier, licenciement, licencié -> « licenci »
    import snowballstemmer

    _FRENCH = snowballstemmer.stemmer("french")
except ImportError:  # le service marche sans, avec une recherche un peu moins bonne
    _FRENCH = None


@lru_cache(maxsize=200_000)
def stem(token: str) -> str:
    """Racine approchée d'un mot déjà normalisé. Arabe : « والطلاق » -> « طلاق », « الأجور » -> « اجور »."""
    if "\u0600" <= token[0] <= "\u06ff":
        for prefix in _AR_PREFIXES:
            if token.startswith(prefix) and len(token) - len(prefix) >= 3:
                token = token[len(prefix):]
                break
        for suffix in _AR_SUFFIXES:
            if token.endswith(suffix) and len(token) - len(suffix) >= 3:
                return token[: -len(suffix)]
        return token
    if _FRENCH is None or token.isdigit() or len(token) < 4:
        return token
    return _FRENCH.stemWord(token)


def words(text: str, remove_stopwords: bool = True) -> list[str]:
    """Mots normalisés (sans accents ni voyelles arabes), sans racinisation."""
    text = strip_latin_accents(normalize_arabic(text)).lower()
    text = re.sub(r"[\u0660-\u0669]", lambda m: str(ord(m.group()) - 0x0660), text)
    # lettres arabes seulement : « ؟ » « ، » « ؛ » sont dans le même bloc Unicode et restaient collées au mot
    tokens = re.findall(r"[\u0621-\u064A]+|[a-z0-9]+", text)
    if remove_stopwords:
        tokens = [t for t in tokens if t not in FRENCH_STOPWORDS and t not in _ARABIC_STOP and len(t) > 1]
    return tokens


def tokenize(text: str, remove_stopwords: bool = True) -> list[str]:
    """Mots racinisés : ce que le BM25 indexe et cherche."""
    return [stem(t) for t in words(text, remove_stopwords)]
