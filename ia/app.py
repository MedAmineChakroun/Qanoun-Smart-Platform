import streamlit as st
from config import (
    INDEX_DIR, EMBEDDING_MODEL, LLM_GGUF_PATH,
    LLM_N_THREADS, LLM_GPU_LAYERS,
)
from src.pipeline import RAGPipeline

st.set_page_config(
    page_title="QanounAI",
    page_icon="⚖️",
    layout="wide",
)


@st.cache_resource
def load_pipeline():
    return RAGPipeline(
        index_dir=INDEX_DIR,
        embedding_model=EMBEDDING_MODEL,
        llm_path=LLM_GGUF_PATH,
        n_threads=LLM_N_THREADS,
        n_gpu_layers=LLM_GPU_LAYERS,
    )


st.title("⚖️ QanounAI")
st.caption(
    "Assistant juridique tunisien — information juridique générale, "
    "ne remplace pas un avocat."
)

with st.sidebar:
    st.header("Options")
    k_final = st.slider("Nombre maximal d'articles cités", 1, 8, 4)
    st.markdown("---")
    st.warning(
        "⚠️ Ce chatbot fournit des informations juridiques générales. "
        "Pour une situation personnelle, consultez un avocat."
    )

question = st.text_area(
    "Posez votre question juridique (arabe ou français)",
    height=100,
)

if st.button("Demander", type="primary") and question.strip():
    with st.spinner("Recherche et génération..."):
        pipe = load_pipeline()
        result = pipe.ask(question.strip(), k_final=k_final)

    if result["answer"]:
        st.markdown("### Réponse")
        st.write(result["answer"])
    else:
        st.warning("LLM non chargé — sources uniquement.")

    st.markdown("### Sources")
    for i, src in enumerate(result["sources"], 1):
        meta = src["metadata"]
        label = (
            f"Source {i} — {meta.get('code', '?')}, "
            f"art. {meta.get('article', '?')} "
            f"(score RRF : {src['rrf_score']:.4f})"
        )
        with st.expander(label):
            st.write(src["texte"])