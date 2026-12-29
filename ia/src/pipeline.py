"""Question -> articles pertinents -> réponse. Chaque gros modèle est facultatif (voir RAGPipeline.mode)."""
import pickle
import time
from pathlib import Path

from .answer_check import check_citations, hide_personal_data, is_refusal, without_personal_data
from .bm25 import BM25
from .follow_up import is_follow_up, search_text
from .llm import ModelError
from .prompt import NOT_FOUND, add_warnings, build_extract_answer, build_messages, detect_lang
from .retriever import HybridRetriever
from .source_select import DEFAULT_MAX_ARTICLES, DEFAULT_MAX_CHARS, build_article_index, select_sources

WHOLE_TEXT = 4000     # caractères donnés au modèle pour un article (99 % des articles tiennent en entier)
RETRY_WITHIN = 60     # secondes
DOUBTFUL = 0.7        # sous cette couverture, un refus du modèle suffit à juger la question hors sujet
RETRY = {"fr": "Réécris la réponse. Cite après chaque règle un des articles fournis, sous la forme exacte de son en-tête, et aucun autre.",
         "ar": "أعد كتابة الإجابة. اذكر بعد كل قاعدة أحد الفصول المقدمة بنفس صيغة عنوانه، ولا تذكر أي فصل آخر."}


class RAGPipeline:
    """
    index_dir/documents.pkl  : textes et métadonnées des chunks (obligatoire)
    index_dir/bm25.pkl       : index par mots-clés (obligatoire)
    index_dir/vector_store/  : vecteurs e5 (facultatif : sans eux, recherche par mots-clés seule)
    llm                      : modèle qui rédige la réponse (src/llm.py) ; llm_path : fichier GGUF chargé à défaut.
                               Sans modèle, la réponse est faite d'extraits de loi.
    """

    def __init__(self, index_dir, embedding_model=None, llm_path=None, n_threads=8, n_gpu_layers=0,
                 max_articles=DEFAULT_MAX_ARTICLES, max_chars=DEFAULT_MAX_CHARS, min_coverage=0.0, llm=None):
        index_dir = Path(index_dir)
        if not (index_dir / "documents.pkl").exists():
            raise FileNotFoundError(f"Index absent de {index_dir} : lancez d'abord « python scripts/ingest.py ».")
        with open(index_dir / "documents.pkl", "rb") as f:
            data = pickle.load(f)
        with open(index_dir / "bm25.pkl", "rb") as f:
            self.bm25: BM25 = pickle.load(f)
        self.ids, self.documents, self.metadatas = data["ids"], data["documents"], data["metadatas"]
        self.article_index = build_article_index(self.ids, self.documents, self.metadatas)
        store, embedder = self._load_vectors(index_dir, embedding_model)
        self.retriever = HybridRetriever(self.ids, self.documents, self.metadatas, self.bm25,
                                         self.article_index, store, embedder)
        self.max_articles, self.max_chars, self.min_coverage = max_articles, max_chars, min_coverage
        self.last_error = ""   # pourquoi la dernière réponse n'a pas été rédigée (scripts/essayer_reponse.py)
        self.llm = llm or self._load_llm(llm_path, n_threads, n_gpu_layers)

    def _load_vectors(self, index_dir: Path, embedding_model):
        if not embedding_model or not (index_dir / "vector_store" / "embeddings.npy").exists():
            print("[INFO] Pas de vecteurs : recherche par mots-clés seule.")
            return None, None
        try:
            from .embedder import Embedder
            from .vector_store import VectorStore

            store = VectorStore.load(index_dir / "vector_store")
            if store.ids != self.ids:
                print("[ATTENTION] Les vecteurs ne correspondent plus aux textes : relancez scripts/ingest.py.")
                return None, None
            return store, Embedder(embedding_model)
        except Exception as error:  # modèle non téléchargé, bibliothèque absente…
            print(f"[ATTENTION] Recherche par le sens indisponible ({error}) : mots-clés seuls.")
            return None, None

    @staticmethod
    def _load_llm(llm_path, n_threads, n_gpu_layers):
        if not llm_path or not Path(llm_path).exists():
            print(f"[INFO] Modèle de langue absent ({llm_path}) : réponses faites d'extraits de loi.")
            return None
        try:
            from .llm import LLM

            return LLM(llm_path, n_threads=n_threads, n_gpu_layers=n_gpu_layers)
        except Exception as error:
            print(f"[ATTENTION] Modèle de langue non chargé ({error}) : réponses faites d'extraits de loi.")
            return None

    @property
    def mode(self) -> dict:
        return {"recherche": "hybride" if self.retriever.vector_store is not None else "mots-cles",
                "reponse": "redigee" if self.llm else "extraits",
                "modele": getattr(self.llm, "name", "") if self.llm else ""}

    def retrieve(self, question: str, max_articles: int | None = None, max_chars: int | None = None,
                 exclude: str | None = None, whole_chars: int | None = None) -> list[dict]:
        hits = self.retriever.search(without_personal_data(question), exclude=exclude)
        return select_sources(hits, self.article_index, max_articles or self.max_articles,
                              max_chars or self.max_chars, lang=detect_lang(question), whole_chars=whole_chars)

    def is_off_topic(self, sources: list[dict]) -> bool:
        """Aucun article ne contient assez de notions de la question."""
        return not sources or self.best_coverage(sources) < self.min_coverage

    @staticmethod
    def best_coverage(sources: list[dict]) -> float:
        return max((s.get("couverture") or 0.0 for s in sources), default=0.0)

    def ask(self, question: str, k_final: int | None = None, history: list[dict] | None = None) -> dict:
        """k_final = nombre maximal d'ARTICLES sans modèle. mode : « redige », « extraits » ou « hors_sujet ».

        history : échanges précédents, [{"question": …, "answer": …}], du plus ancien au plus récent."""
        lang = detect_lang(question)
        history = history or []
        follows = bool(history) and is_follow_up(question)
        self.last_error = ""
        if self.llm is None:
            sources = self.retrieve(search_text(question, history) if follows else question, max_articles=k_final)
            if self.is_off_topic(sources):
                return self._off_topic(lang)
            return self._extracts(sources, lang)

        # Le modèle lit plus d'articles que l'utilisateur n'en verra, et en entier : les exceptions sont souvent à la fin.
        most, chars = getattr(self.llm, "max_articles", self.max_articles), getattr(self.llm, "max_chars", self.max_chars)
        sources = self.retrieve(question, most, chars, whole_chars=WHOLE_TEXT)
        coverage = self.best_coverage(sources)
        if not follows and self.is_off_topic(sources):
            return self._off_topic(lang)
        if history:   # « quel est le délai ? » : les articles de la question précédente restent sous les yeux du modèle
            seen = {self._article(s) for s in sources}
            before = self.retrieve(search_text(question, history), max(2, most * 2 // 5), chars // 3, whole_chars=WHOLE_TEXT)
            sources = [*before, *(s for s in sources if self._article(s) not in {self._article(b) for b in before})] if follows \
                else [*sources, *(b for b in before if self._article(b) not in seen)]
            if follows:
                coverage = max(coverage, self.best_coverage(before))
        return self._write(question, sources, lang, coverage, history)

    @staticmethod
    def _article(source: dict) -> tuple:
        return source["metadata"].get("code"), str(source["metadata"].get("article"))

    @staticmethod
    def _off_topic(lang: str) -> dict:
        return {"answer": NOT_FOUND[lang], "sources": [], "lang": lang, "mode": "hors_sujet"}

    @staticmethod
    def _extracts(sources: list[dict], lang: str, reason: str = "") -> dict:
        sources = sources[:3]
        return {"answer": build_extract_answer(sources, lang, reason), "sources": sources, "lang": lang, "mode": "extraits"}

    def _write(self, question: str, sources: list[dict], lang: str, coverage: float, history: list[dict]) -> dict:
        """Réponse rédigée, puis contrôlée. En cas de doute ou de panne : les articles, sans rédaction."""
        if getattr(self.llm, "external", False):
            question = hide_personal_data(question, lang)
            history = [{key: hide_personal_data(turn[key], lang) for key in ("question", "answer")} for turn in history]
        messages = build_messages(question, sources, lang=lang, history=history)
        start = time.monotonic()
        for _ in range(2):
            try:
                answer = self.llm.generate_chat(messages, max_tokens=900, temperature=0.2)
            except ModelError as error:
                self.last_error = str(error)
                print(f"[ATTENTION] Réponse non rédigée : {error}")
                return self._extracts(sources, lang, "panne")
            if is_refusal(answer):
                self.last_error = "le modèle n'a pas trouvé la réponse dans les articles"
                if coverage < DOUBTFUL:   # « recette du couscous » : quelques mots en commun, sans plus
                    return self._off_topic(lang)
                return self._extracts(sources, lang, "sans_reponse")
            cited, unknown = check_citations(answer, sources)
            if cited and not unknown:
                return {"answer": add_warnings(answer, cited, lang), "sources": cited, "lang": lang, "mode": "redige"}
            self.last_error = f"articles cités absents des textes : {', '.join(unknown)}" if unknown else "aucun article cité"
            print(f"[ATTENTION] Réponse écartée : {self.last_error}")
            if time.monotonic() - start > RETRY_WITHIN:
                break   # trop lent pour une seconde tentative
            messages = [*messages, {"role": "assistant", "content": answer}, {"role": "user", "content": RETRY[lang]}]
        return self._extracts(sources, lang, "non_verifiee")
