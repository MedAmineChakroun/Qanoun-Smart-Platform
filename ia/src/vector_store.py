import numpy as np
import pickle
from pathlib import Path


class VectorStore:
    """Base vectorielle numpy, similarité cosinus."""

    def __init__(self, dim: int):
        self.dim = dim
        self.embeddings = np.zeros((0, dim), dtype=np.float32)
        self.ids: list[str] = []
        self.documents: list[str] = []
        self.metadatas: list[dict] = []

    def add(self, ids: list[str], embeddings: np.ndarray,
            documents: list[str], metadatas: list[dict]):
        embeddings = np.asarray(embeddings, dtype=np.float32)
        norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        embeddings = embeddings / norms

        if len(self.embeddings):
            self.embeddings = np.vstack([self.embeddings, embeddings])
        else:
            self.embeddings = embeddings

        self.ids.extend(ids)
        self.documents.extend(documents)
        self.metadatas.extend(metadatas)

    def search(self, query_embedding: np.ndarray, k: int = 20) -> list[tuple[int, float]]:
        q = np.asarray(query_embedding, dtype=np.float32).reshape(-1)
        n = np.linalg.norm(q)
        if n == 0:
            return []
        q = q / n
        scores = self.embeddings @ q
        if len(scores) == 0:
            return []
        k = min(k, len(scores))
        idx = np.argpartition(-scores, k - 1)[:k]
        idx = sorted(idx, key=lambda i: scores[i], reverse=True)
        return [(int(i), float(scores[i])) for i in idx]

    def save(self, path: Path):
        path = Path(path)
        path.mkdir(parents=True, exist_ok=True)
        np.save(path / "embeddings.npy", self.embeddings)
        with open(path / "meta.pkl", "wb") as f:
            pickle.dump({
                "ids": self.ids,
                "documents": self.documents,
                "metadatas": self.metadatas,
                "dim": self.dim,
            }, f)

    @classmethod
    def load(cls, path: Path) -> "VectorStore":
        path = Path(path)
        embeddings = np.load(path / "embeddings.npy")
        with open(path / "meta.pkl", "rb") as f:
            meta = pickle.load(f)
        s = cls(dim=meta["dim"])
        s.embeddings = embeddings
        s.ids = meta["ids"]
        s.documents = meta["documents"]
        s.metadatas = meta["metadatas"]
        return s

    def __len__(self):
        return len(self.ids)