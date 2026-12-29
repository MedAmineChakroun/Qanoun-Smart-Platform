"""Qanoun-AI : service de réponse juridique (FastAPI).

Appelé uniquement par l'API ASP.NET (le navigateur ne le contacte jamais) : /ask et /retrieve exigent la clé
de service dans l'en-tête X-Api-Key. La clé est lue dans ia/.env (AI_API_KEY), créé par le script d'installation.

    uvicorn api:app --host 127.0.0.1 --port 8000
--host 127.0.0.1 : seul cet ordinateur peut joindre le service.
"""
import logging
import os
import threading

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from config import (ASK_MAX_ARTICLES, ASK_MAX_CHARS, ASK_QUEUE_TIMEOUT, EMBEDDING_MODEL, GEMINI_API_KEY, GEMINI_MODELES,
                    INDEX_DIR, LLM_FOURNISSEUR, LLM_GGUF_PATH, LLM_GPU_LAYERS, LLM_N_THREADS, OLLAMA_MODELE, OLLAMA_URL,
                    SEUIL_COUVERTURE)
from src.llm import ModelError, make_llm
from src.pipeline import RAGPipeline
from src.prompt import detect_lang
from src.service_key import AuthError, check_service_key

log = logging.getLogger("uvicorn.error")
app = FastAPI(title="QanounAI — Service de réponse", version="1.0.0")

pipeline: RAGPipeline | None = None
_llm_lock = threading.Lock()  # un modèle installé sur cet ordinateur ne traite qu'une question à la fois


def require_service(x_api_key: str | None = Header(default=None)) -> None:
    """Dépendance FastAPI : exige la clé de service (en-tête X-Api-Key), sinon 401."""
    try:
        check_service_key(x_api_key)
    except AuthError as e:
        # Le détail reste dans les journaux du serveur ; l'appelant reçoit un message neutre.
        log.warning("[auth] refus : %s", e)
        raise HTTPException(status_code=401, detail="Clé de service absente ou invalide")


class RetrieveRequest(BaseModel):
    question: str
    k_final: int = Field(default=4, ge=1, le=10)   # nombre maximal d'articles


class Source(BaseModel):
    chunk_id: str
    texte: str
    metadata: dict
    rrf_score: float


class RetrieveResponse(BaseModel):
    sources: list[Source]
    lang: str


class Turn(BaseModel):
    question: str = Field(max_length=2000)
    answer: str = Field(max_length=2000)


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    conversation_id: str | None = None
    history: list[Turn] = Field(default=[], max_length=2)   # échanges précédents, du plus ancien au plus récent


class AskSource(BaseModel):
    code: str
    article: str
    type: str          # toujours "article" : une entrée de FAQ n'est plus jamais citée comme source
    extrait: str       # début du texte, pour un éventuel affichage


class AskResponse(BaseModel):
    answer: str
    sources: list[AskSource]
    lang: str
    mode: str          # "redige" (modèle de langue), "extraits" (textes de loi seuls) ou "hors_sujet"


@app.on_event("startup")
def startup():
    global pipeline
    if not os.getenv("AI_API_KEY"):
        print("[WARN] AI_API_KEY n'est pas définie : /ask et /retrieve répondront 401 à tout le monde.")
    print("Chargement du pipeline (index + modèle)... cela peut prendre quelques minutes.")
    try:
        llm = make_llm(LLM_FOURNISSEUR, GEMINI_API_KEY, GEMINI_MODELES, OLLAMA_MODELE, OLLAMA_URL)
    except ModelError as error:
        print(f"[ATTENTION] {error} : relancez 6-reponses.bat. Réponses faites d'extraits de loi.")
        llm = None
    pipeline = RAGPipeline(
        index_dir=INDEX_DIR,
        embedding_model=EMBEDDING_MODEL,
        llm_path=LLM_GGUF_PATH,
        n_threads=LLM_N_THREADS,
        n_gpu_layers=LLM_GPU_LAYERS,
        max_articles=ASK_MAX_ARTICLES,
        max_chars=ASK_MAX_CHARS,
        min_coverage=SEUIL_COUVERTURE,
        llm=llm,
    )
    print(f"Service prêt : recherche {pipeline.mode['recherche']}, réponses {pipeline.mode['reponse']} {pipeline.mode['modele']}".rstrip() + ".")


@app.get("/health")
def health():
    if pipeline is None:
        return {"status": "demarrage"}
    return {"status": "ok", "passages": len(pipeline.ids), "cle_configuree": bool(os.getenv("AI_API_KEY")), **pipeline.mode}


@app.post("/retrieve", response_model=RetrieveResponse, dependencies=[Depends(require_service)])
def retrieve(req: RetrieveRequest):
    assert pipeline is not None
    lang = detect_lang(req.question)
    sources = pipeline.retrieve(req.question, max_articles=req.k_final)
    return RetrieveResponse(sources=[Source(**s) for s in sources], lang=lang)


@app.post("/ask", response_model=AskResponse)
def ask(req: AskRequest, _: None = Depends(require_service)):
    if pipeline is None:
        raise HTTPException(status_code=503, detail="Service en cours de démarrage")
    serial = getattr(pipeline.llm, "serial", False)
    if serial and not _llm_lock.acquire(timeout=ASK_QUEUE_TIMEOUT):
        raise HTTPException(status_code=429, detail="Service occupé, réessayez dans un instant")
    try:
        result = pipeline.ask(req.question.strip(), k_final=ASK_MAX_ARTICLES, history=[turn.model_dump() for turn in req.history])
    finally:
        if serial:
            _llm_lock.release()

    sources = []
    for s in result["sources"]:
        meta = s["metadata"]
        sources.append(AskSource(
            code=str(meta.get("code", "")),
            article=str(meta.get("article", "")),
            type=str(meta.get("type", "article")),
            extrait=s["texte"][:300],
        ))
    return AskResponse(answer=result["answer"] or "", sources=sources, lang=result["lang"], mode=result["mode"])
