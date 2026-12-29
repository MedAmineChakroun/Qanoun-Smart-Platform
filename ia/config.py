"""Réglages du service. Chaque valeur peut être changée par une variable d'environnement (ou le fichier .env)."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def _load_env_file() -> None:
    """Lit ia/.env (créé par le script d'installation, jamais envoyé dans Git) sans écraser l'environnement."""
    path = BASE_DIR / ".env"
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"'))


_load_env_file()

RAW_DIR = BASE_DIR / "data" / "raw"
INDEX_DIR = Path(os.getenv("INDEX_DIR", BASE_DIR / "data" / "index"))
MODELS_DIR = BASE_DIR / "models"

# --- Embedding (recherche par le sens ; facultatif : sans lui, recherche par mots-clés seule) ---
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "intfloat/multilingual-e5-small")

# --- Modèle qui rédige la réponse (réglé par 6-reponses.bat ; sans lui, le service répond avec les extraits de loi) ---
LLM_FOURNISSEUR = os.getenv("LLM_FOURNISSEUR", "")          # gemini, ollama ou vide
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
# Le second modèle prend le relais si le premier est saturé ou si son quota gratuit du jour est épuisé.
GEMINI_MODELES = [m.strip() for m in os.getenv("GEMINI_MODELES", "gemini-3.8-flash,gemini-3.5-flash-lite").split(",") if m.strip()]
OLLAMA_MODELE = os.getenv("OLLAMA_MODELE", "qwen3.5:4b")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
# Autre possibilité : un fichier GGUF chargé par llama-cpp-python (1-installer.bat -Complet)
LLM_GGUF_PATH = Path(os.getenv("LLM_GGUF_PATH", MODELS_DIR / "qwen2.5-3b-instruct-q4_k_m.gguf"))
LLM_N_THREADS = int(os.getenv("LLM_N_THREADS", "8"))        # scripts/mesurer_temps.py aide à choisir
LLM_GPU_LAYERS = int(os.getenv("LLM_GPU_LAYERS", "0"))      # 0 = CPU ; 35+ avec un GPU NVIDIA

# --- Réponse ---
ASK_MAX_ARTICLES = int(os.getenv("ASK_MAX_ARTICLES", "4"))  # articles donnés au modèle et cités
ASK_MAX_CHARS = int(os.getenv("ASK_MAX_CHARS", "3200"))     # budget de contexte, en caractères
ASK_QUEUE_TIMEOUT = float(os.getenv("ASK_QUEUE_TIMEOUT", "30"))
# Couverture minimale (0 à 1) : en dessous, la question est jugée hors sujet (scripts/calibrer_seuil.py)
SEUIL_COUVERTURE = float(os.getenv("SEUIL_COUVERTURE", "0.42"))

# --- Chunking ---
MAX_CHUNK_CHARS = 1500
