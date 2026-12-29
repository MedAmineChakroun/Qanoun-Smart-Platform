import numpy as np
from sentence_transformers import SentenceTransformer


class Embedder:
    def __init__(self, model_name: str = "intfloat/multilingual-e5-small",device: str | None = None):
        self.model = SentenceTransformer(model_name,device=device,model_kwargs={"low_cpu_mem_usage": True})
        self._is_e5 = "e5" in model_name.lower()

    def encode_passages(self, texts: list[str], batch_size: int = 32) -> np.ndarray:
        if self._is_e5:
            texts = [f"passage: {t}" for t in texts]
        return self.model.encode(
            texts, batch_size=batch_size,
            normalize_embeddings=True, show_progress_bar=True,
        )

    def encode_query(self, query: str) -> np.ndarray:
        q = f"query: {query}" if self._is_e5 else query
        return self.model.encode([q], normalize_embeddings=True)[0]