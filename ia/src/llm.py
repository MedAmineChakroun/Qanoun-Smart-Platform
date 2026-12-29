"""Modèles de langue qui rédigent la réponse à partir des articles trouvés. Tous ont la même méthode generate_chat.

    LLMGemini : service de Google (clé gratuite, Internet). Rapide ; la question sort de l'ordinateur.
    LLMOllama : programme Ollama sur cet ordinateur. Rien ne sort ; plus lent.
    LLM       : fichier GGUF chargé par llama-cpp-python (mode -Complet de l'installation).
"""
import json
import re
import socket
import urllib.error
import urllib.request
from pathlib import Path


class ModelError(Exception):
    """Le modèle n'a pas répondu. Le message est en français et ne contient jamais la clé."""

    def __init__(self, message: str, code: int | None = None):
        super().__init__(message)
        self.code = code


def _post(url: str, body: dict, headers: dict, timeout: float) -> dict:
    request = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), method="POST",
                                     headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raise ModelError(_error_text(error.read()) or f"erreur {error.code}", error.code) from None
    except (TimeoutError, socket.timeout):
        raise ModelError(f"pas de réponse après {timeout:.0f} secondes") from None
    except urllib.error.URLError as error:
        if isinstance(error.reason, (TimeoutError, socket.timeout)):
            raise ModelError(f"pas de réponse après {timeout:.0f} secondes") from None
        raise ModelError(f"service injoignable ({error.reason})") from None
    except (ValueError, OSError) as error:
        raise ModelError(f"réponse illisible ({type(error).__name__})") from None


def _error_text(raw: bytes) -> str:
    """Message d'erreur du service : {"error": "…"}, {"error": {"message": "…"}} ou une liste de ces objets."""
    try:
        data = json.loads(raw.decode("utf-8"))
    except ValueError:
        return ""
    if isinstance(data, list):
        data = data[0] if data else {}
    error = data.get("error", "") if isinstance(data, dict) else ""
    return str(error.get("message", "") if isinstance(error, dict) else error).strip()[:300]


def clean_answer(text: str, truncated: bool = False) -> str:
    """Retire la réflexion du modèle. Une réponse coupée s'arrête à sa dernière phrase entière, et le montre."""
    text = re.sub(r"<think>.*?(?:</think>|\Z)", "", text or "", flags=re.S).strip()
    if truncated and text:
        end = max(text.rfind(mark) for mark in (". ", ".\n", "؟", "]", "\n"))
        text = (text[:end + 1].rstrip() if end > len(text) // 2 else text) + " […]"
    return text


GEMINI_CAUSES = {404: "ce modèle n'existe plus, changez GEMINI_MODELES dans ia/.env", 429: "quota gratuit épuisé, réessayez plus tard",
                 500: "panne chez Google", 503: "service de Google saturé"}


class LLMGemini:
    name = "gemini"
    external = True        # la question part sur Internet : les numéros et adresses e-mail sont masqués avant
    serial = False         # plusieurs questions à la fois
    max_articles = 15      # le bon article est dans la liste 84 fois sur 100 (66 avec quatre articles)
    max_chars = 30000
    URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"

    def __init__(self, key: str, models: list[str], timeout: float = 60, url: str | None = None):
        if not key:
            raise ModelError("la clé GEMINI_API_KEY est vide")
        self.key, self.models, self.timeout, self.url = key, models, timeout, url or self.URL

    def generate_chat(self, messages: list[dict], max_tokens: int = 900, temperature: float = 0.2) -> str:
        error = None
        for model in self.models:   # le second prend le relais si le premier est saturé, épuisé pour la journée ou retiré
            # max_tokens compte aussi la réflexion du modèle : il faut de la place en plus de la réponse.
            # Pas de température : Google conseille de garder sa valeur par défaut avec ces modèles.
            body = {"model": model, "messages": messages, "reasoning_effort": "low", "max_tokens": max_tokens + 3000}
            try:
                data = _post(self.url, body, {"Authorization": f"Bearer {self.key}"}, self.timeout)
            except ModelError as failure:
                detail = str(failure).replace(self.key, "…")
                refused = failure.code in (401, 403) or (failure.code == 400 and "api key" in detail.lower())
                cause = "Google refuse cette clé" if refused else GEMINI_CAUSES.get(failure.code, "")
                error = ModelError(f"{model} : {cause} ({detail})" if cause else f"{model} : {detail}", failure.code)
                if refused or failure.code == 400:
                    raise error from None   # un autre modèle ne changera rien
                continue
            choice = (data.get("choices") or [{}])[0]
            text = clean_answer((choice.get("message") or {}).get("content") or "", choice.get("finish_reason") == "length")
            if text:
                return text
            error = ModelError(f"{model} : réponse vide ({choice.get('finish_reason') or 'sans raison'})")
        raise error


class LLMOllama:
    name = "ollama"
    external = False
    serial = True          # un ordinateur ordinaire ne rédige qu'une réponse à la fois
    max_articles = 5       # plus de texte = plus lent, et un petit modèle s'y perd
    max_chars = 5000

    def __init__(self, model: str, url: str = "http://127.0.0.1:11434", timeout: float = 230):
        self.model, self.url, self.timeout = model, url.rstrip("/"), timeout   # l'API ASP.NET attend 270 s

    def generate_chat(self, messages: list[dict], max_tokens: int = 900, temperature: float = 0.2) -> str:
        body = {"model": self.model, "messages": messages, "stream": False,
                "think": False,            # sans quoi qwen3.5 réfléchit plusieurs minutes avant d'écrire
                "keep_alive": "30m",       # garde le modèle en mémoire entre deux questions
                "options": {"num_ctx": 8192, "num_predict": max_tokens, "temperature": temperature}}
        try:
            data = _post(f"{self.url}/api/chat", body, {}, self.timeout)
        except ModelError as error:
            if error.code is None and "injoignable" in str(error):
                raise ModelError("Ollama ne répond pas : ouvrez l'application Ollama (menu Démarrer)") from None
            if error.code == 404:
                raise ModelError(f"le modèle {self.model} n'est pas téléchargé : ollama pull {self.model}", 404) from None
            raise
        text = clean_answer((data.get("message") or {}).get("content") or "", data.get("done_reason") == "length")
        if not text:
            raise ModelError("réponse vide")
        return text


def make_llm(provider: str, gemini_key: str = "", gemini_models: list[str] | None = None,
             ollama_model: str = "", ollama_url: str = ""):
    """Modèle choisi par 6-reponses.bat, ou None (aucun choix : fichier GGUF s'il existe, sinon extraits de loi)."""
    provider = (provider or "").strip().lower()
    if provider == "gemini":
        return LLMGemini(gemini_key, gemini_models or [])
    if provider == "ollama":
        return LLMOllama(ollama_model, ollama_url)
    if provider:
        raise ModelError(f"LLM_FOURNISSEUR inconnu : {provider} (gemini ou ollama)")
    return None


class LLM:
    """Wrapper llama-cpp-python : inférence locale, sans serveur."""

    name, external, serial, max_articles, max_chars = "gguf", False, True, 4, 3200

    def __init__(self, model_path: str | Path, n_ctx: int = 4096,
                 n_threads: int = 8, n_gpu_layers: int = 0):
        path = Path(model_path)
        if not path.exists():
            raise FileNotFoundError(
                f"Modèle introuvable : {path}\n"
                f"Téléchargez un GGUF depuis Hugging Face et placez-le ici."
            )
        from llama_cpp import Llama
        self.llm = Llama(
            model_path=str(path),
            n_ctx=n_ctx,
            n_threads=n_threads,
            n_gpu_layers=n_gpu_layers,
            verbose=False,
        )

    def generate_chat(self, messages: list[dict], max_tokens: int = 512,
                      temperature: float = 0.2) -> str:
        out = self.llm.create_chat_completion(
            messages=messages,
            max_tokens=max_tokens,
            temperature=temperature,
            top_p=0.9,
        )
        return out["choices"][0]["message"]["content"].strip()


class LLMTransformers:
    """Fallback si llama-cpp-python ne s'installe pas (Windows)."""

    def __init__(self, model_name: str = "Qwen/Qwen2.5-3B-Instruct",
                 device: str = "auto"):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
        self.tokenizer = AutoTokenizer.from_pretrained(model_name)
        self.model = AutoModelForCausalLM.from_pretrained(
            model_name,
            torch_dtype=torch.float16 if torch.cuda.is_available() else torch.float32,
            device_map=device,
        )

    def generate_chat(self, messages: list[dict], max_tokens: int = 512,
                      temperature: float = 0.2) -> str:
        prompt = self.tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True
        )
        inputs = self.tokenizer(prompt, return_tensors="pt").to(self.model.device)
        out = self.model.generate(
            **inputs,
            max_new_tokens=max_tokens,
            temperature=temperature,
            do_sample=temperature > 0,
            top_p=0.9,
        )
        gen = out[0][inputs["input_ids"].shape[1]:]
        return self.tokenizer.decode(gen, skip_special_tokens=True).strip()
