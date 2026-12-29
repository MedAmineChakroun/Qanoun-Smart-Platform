"""Question en arabe ou en français -> notions cherchées dans les deux langues.

POURQUOI : le BM25 est lexical. Or le Code des obligations et des contrats n'existe ici qu'en français, le Code
pénal et le Code des sociétés commerciales qu'en arabe. On traduit donc les mots juridiques de la question grâce au
glossaire (data/glossaire_ar_fr.json, le MÊME que celui de la page Recherche du site, exporté depuis
frontend/src/data/glossaireArFr.js par `node tools/export-glossary.mjs`).

Ce module reproduit à l'identique l'algorithme de frontend/src/data/arabicSearch.js ; tests/test_query_expand.py
vérifie les mêmes cas (tools/fixtures/expand-cases.json) que le test JavaScript.
"""
from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass, field
from itertools import product
from pathlib import Path

GLOSSARY_PATH = Path(__file__).resolve().parent.parent / "data" / "glossaire_ar_fr.json"

_ARABIC_LETTER = re.compile(r"[\u0600-\u06FF]")
_DIACRITICS = re.compile(r"[\u0617-\u061A\u064B-\u0655\u0670\u06D6-\u06ED\u0640]")
_PREFIXES = ["وال", "بال", "كال", "فال", "لل", "ال", "و", "ف", "ب", "ل", "ك"]
_SUFFIXES = ["ات", "ون", "ين", "ان", "ها", "هم", "ه", "ا"]
_FR_STOPWORDS = set(
    "a au aux avec ce ces dans de des du d en et il la le les l ou par pour qu que qui sur un une est ont sont se son sa ses n'est y quel quelle quels quelles comment quand combien pourquoi peut peut-on peuvent doit doivent faut etre avoir fait faire cas tunisie tunisien tunisienne selon entre apres avant pendant plus moins tout tous toute toutes meme si ne pas n s c on je mon ma mes elle ils elles leur leurs cette cet lors chaque obtenir demander savoir causes raisons conditions".split()
)
_SUFFIX_WORDS = {
    "bis": "bis", "ter": "ter", "quater": "quater", "quinquies": "quinquies",
    "sexies": "sexies", "septies": "septies", "quinter": "quinter",
}


def contains_arabic(value: str) -> bool:
    return bool(_ARABIC_LETTER.search(value or ""))


def normalize_ar(value: str) -> str:
    s = _DIACRITICS.sub("", value or "")
    s = re.sub(r"[\u0660-\u0669]", lambda m: str(ord(m.group()) - 0x0660), s)
    s = re.sub(r"[\u06F0-\u06F9]", lambda m: str(ord(m.group()) - 0x06F0), s)
    for src in "أإآٱ":
        s = s.replace(src, "ا")
    return (
        s.replace("ى", "ي").replace("ئ", "ي").replace("ؤ", "و").replace("ة", "ه")
        .replace("؟", " ").replace("،", " ").replace("؛", " ")
    )


def fold_latin(value: str) -> str:
    s = (value or "").lower().replace("œ", "oe")
    s = re.sub(r"[’‘`´]", "'", s)
    s = "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s).strip()


def normalize_text(value: str) -> str:
    return fold_latin(normalize_ar(value))


def _strip_definite(word: str) -> str:
    return word[2:] if word.startswith("ال") and len(word) - 2 >= 2 else word


def _stem_phrase(phrase: str) -> str:
    return " ".join(_strip_definite(w) for w in normalize_ar(phrase).split())


def word_forms(word: str) -> list[str]:
    forms: list[str] = []

    def push(form: str) -> None:
        if form and len(form) >= 2 and form not in forms:
            forms.append(form)

    push(word)
    layer = [word]
    for _ in range(2):
        nxt = []
        for form in layer:
            for prefix in _PREFIXES:
                if form.startswith(prefix) and len(form) - len(prefix) >= 2:
                    stem = form[len(prefix):]
                    if stem not in forms:
                        nxt.append(stem)
                    push(stem)
        layer = nxt
    for form in list(forms):
        for suffix in _SUFFIXES:
            if form.endswith(suffix) and len(form) - len(suffix) >= 3:
                push(form[: -len(suffix)])
        for suffix in ("تها", "تهم", "ته"):  # ta marbuta devant un pronom : « تصفيتها » -> « تصفية »
            if form.endswith(suffix) and len(form) - len(suffix) >= 3:
                push(form[: -len(suffix)] + "ه")
    return forms


def slugify(value: str) -> str:
    s = re.sub(r"[^a-z0-9\u0600-\u06ff]+", "-", normalize_text(value))
    return re.sub(r"^-+|-+$", "", s) or "code"


@dataclass
class Group:
    """Une notion de la question : `fr` et `ar` sont ses formes possibles (« l'une OU l'autre »)."""
    label: str
    fr: list[str] = field(default_factory=list)
    ar: list[str] = field(default_factory=list)


@dataclass
class Analysis:
    terms: list[str] = field(default_factory=list)      # termes français (affichables), dans l'ordre de la question
    groups: list[Group] = field(default_factory=list)   # notions de la question (arabe, français ou mixte)
    ignored: list[str] = field(default_factory=list)    # mots arabes non reconnus
    article: str | None = None                          # « 14-ter »
    code: str | None = None                             # « code-du-travail »


class Glossary:
    def __init__(self, data: dict):
        self.entries = [{"ar": e["ar"], "fr_display": e["fr"], "fr": [fold_latin(t) for t in e["fr"]]} for e in data["entries"]]
        self.index: dict[str, dict] = {}
        self.max_phrase = 1
        for entry in self.entries:
            for variant in entry["ar"]:
                keys = {" ".join(normalize_ar(variant).split()), _stem_phrase(variant)}
                for key in keys:
                    if not key:
                        continue
                    self.index.setdefault(key, entry)
                    self.max_phrase = max(self.max_phrase, len(key.split(" ")))
        stop = [normalize_ar(w) for w in data["stopwords"]]
        self.stop = set(stop) | {_strip_definite(w) for w in stop}
        self.code_aliases = data["codeAliases"]
        # mots courants -> mots de la loi : « héritage » -> « succession »
        self.synonyms = {fold_latin(w): [fold_latin(t) for t in e["loi"]] for e in data.get("synonymesFr", []) for w in e["mots"]}
        self.code_names = sorted({a["fr"] for a in self.code_aliases}, key=len, reverse=True)
        self.suffix_ar = {normalize_ar(k): v for k, v in data["articleSuffix"].items()}
        article_words = "|".join(normalize_ar(w) for w in ["فصل", "الفصل", "مادة", "المادة"])
        suffixes = "|".join(list(self.suffix_ar) + list(_SUFFIX_WORDS) + [r"\d{1,2}"])
        self.article_re = re.compile(
            rf"(?:^|\s)(?:article|art\.?|{article_words})\s*(?:عدد|رقم|n°|no|num)?\s*(\d{{1,4}})"
            rf"(?:\s*[-–]?\s*({suffixes}))?(?=$|\s|[.,;:)])",
            re.IGNORECASE,
        )
        self.bare_re = re.compile(r"^(\d{1,4})(?:[-\s](bis|ter|quater|quinquies|sexies|septies|\d{1,2}))?$")

    def arabic_equivalents(self, token: str) -> list[str]:
        """Sens français -> arabe (même règle que arabicEquivalents dans arabicSearch.js)."""
        def match(term: str) -> bool:
            if term == token:
                return True
            if len(token) >= 5 and not re.search(r"[ '-]", term) and term.startswith(token):
                return True
            return len(term) >= 3 and token.startswith(term) and (len(token) - len(term) <= 2 or len(term) >= 5)

        out: list[str] = []
        for entry in self.entries:
            if any(match(t) for t in entry["fr"]):
                out.extend(entry["ar"])
        return list(dict.fromkeys(out))

    def is_stopword(self, word: str) -> bool:
        return len(word) < 2 or any(f in self.stop for f in word_forms(word))

    def parse_article_ref(self, query: str):
        q = normalize_text(query)
        m = self.article_re.search(q)
        bare = None if m else self.bare_re.match(q.strip())
        found = m or bare
        if not found:
            return None, query
        num = found.group(1)
        suffix = (found.group(2) or "").lower()
        suffix = self.suffix_ar.get(suffix) or _SUFFIX_WORDS.get(suffix) or suffix
        rest = q.replace(m.group(0), " ", 1) if m else ""
        return (f"{num}-{suffix}" if suffix else num), rest

    def analyze(self, query: str) -> Analysis:
        ref, rest_raw = self.parse_article_ref(query)
        rest = normalize_text(rest_raw)
        out = Analysis(article=ref)

        for alias in self.code_aliases:
            for ar_name in alias["ar"]:
                key = normalize_ar(ar_name)
                if not out.code and key in rest:
                    out.code = slugify(alias["fr"])
                    rest = rest.replace(key, " ", 1)
        for name in self.code_names:
            key = fold_latin(name)
            if not out.code and key in rest:
                out.code = slugify(name)
                rest = rest.replace(key, " ", 1)

        original: dict[str, str] = {}
        for word in re.split(r"[\s.,;:!?()«»\"“”/\\؟،]+", query or ""):
            if word:
                original[normalize_text(word)] = word
        label_of = lambda w: original.get(w, w)  # noqa: E731

        tokens = [t for t in re.split(r"[\s.,;:!?()«»\"“”/\\]+", rest) if t]
        seen: set[str] = set()
        i = 0
        while i < len(tokens):
            token = tokens[i]
            if not contains_arabic(token):
                for word in re.split(r"['’-]", token):
                    if len(word) > 1 and word not in _FR_STOPWORDS:
                        forms = list(dict.fromkeys([word, *self.synonyms.get(word, [])]))
                        arabic = [a for form in forms for a in self.arabic_equivalents(form)]
                        out.groups.append(Group(word, forms, list(dict.fromkeys(arabic))))
                i += 1
                continue
            matched = None
            for n in range(min(self.max_phrase, len(tokens) - i), 0, -1):
                piece = tokens[i : i + n]
                if any(not contains_arabic(w) for w in piece):
                    continue
                for combo in product(*[word_forms(w)[:10] for w in piece]):
                    entry = self.index.get(" ".join(combo))
                    if entry:
                        matched = (entry, n)
                        break
                if matched:
                    break
            if matched:
                entry, n = matched
                key = "glossary:" + "/".join(entry["fr"])
                if key not in seen:
                    seen.add(key)
                    out.terms.extend(entry["fr_display"])
                    said = " ".join(tokens[i : i + n])
                    out.groups.append(Group(said, list(entry["fr"]), list(dict.fromkeys([said, *entry["ar"]]))))
                i += n
            elif self.is_stopword(token):
                i += 1
            else:
                out.groups.append(Group(token, [], [token]))
                out.ignored.append(label_of(token))
                i += 1
        return out


_GLOSSARY: Glossary | None = None


def load_glossary(path: Path = GLOSSARY_PATH) -> Glossary:
    global _GLOSSARY
    if _GLOSSARY is None or path != GLOSSARY_PATH:
        with open(path, encoding="utf-8") as f:
            glossary = Glossary(json.load(f))
        if path != GLOSSARY_PATH:
            return glossary
        _GLOSSARY = glossary
    return _GLOSSARY


def french_terms(question: str, glossary: Glossary | None = None) -> list[str]:
    """Termes français déduits des mots arabes de la question ([] si la question n'a pas de lettre arabe)."""
    if not contains_arabic(question):
        return []
    return (glossary or load_glossary()).analyze(question).terms


def expand_for_bm25(question: str, vocab: set[str] | None = None, tokenize=None,
                    glossary: Glossary | None = None, max_per_stem: int = 6) -> str:
    """Question + termes français : à donner au BM25 à la place de la question brute.

    Sans lettre arabe, la question est renvoyée telle quelle. `vocab` (BM25.vocab) permet de transformer un
    début de mot (« licenci ») en mots réellement indexés (« licenciement », « licencie »…), car le BM25
    compare des mots entiers.
    """
    terms = french_terms(question, glossary)
    if not terms:
        return question
    if tokenize is None:
        from .tokenizer_ar import tokenize as tokenize  # noqa: PLC0415
    words: list[str] = []
    for term in terms:
        # « licenci » (début de mot du glossaire) est déjà une racine : on la garde en plus de sa forme racinisée
        for tok in [*tokenize(term), *(t for t in fold_latin(term).split() if len(t) > 3)]:
            if vocab is None or tok in vocab:
                words.append(tok)
            else:
                words.extend(sorted((v for v in vocab if v.startswith(tok)), key=len)[:max_per_stem])
    return f"{question} {' '.join(dict.fromkeys(words))}"
