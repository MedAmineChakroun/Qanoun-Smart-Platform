"""python -m unittest discover -s tests -v"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.source_select import build_article_index, select_sources

# Mini-index : CT 14 en 2 chunks, CT 15, COC 2, et deux entrées de FAQ.
IDS = ["CT-14-0", "CT-14-1", "CT-15-0", "COC-2-0", "FAQ-0", "FAQ-1", "FAQ-2"]
DOCS = ["CT14 début", "CT14 suite", "CT15 texte", "COC2 texte", "Q: préavis ? R: ...", "Q: contrat ? R: ...", "Q: ? R: ..."]
METAS = [
    {"code": "CT", "article": "14", "type": "article"},
    {"code": "CT", "article": "14", "type": "article"},
    {"code": "CT", "article": "15", "type": "article"},
    {"code": "COC", "article": "2", "type": "article"},
    {"code": "FAQ", "article": "0", "type": "faq", "ref_code": "CT", "ref_article": "15"},
    {"code": "FAQ", "article": "1", "type": "faq", "ref_code": "COC", "ref_article": "2"},
    {"code": "FAQ", "article": "2", "type": "faq", "ref_code": "CT", "ref_article": "999"},  # article introuvable
]
INDEX = build_article_index(IDS, DOCS, METAS)


def hit(i, score):
    return {"index": i, "chunk_id": IDS[i], "texte": DOCS[i], "metadata": METAS[i], "rrf_score": score}


class SelectSources(unittest.TestCase):
    def test_l_index_ne_contient_que_des_articles(self):
        self.assertEqual(sorted(INDEX), [("COC", "2"), ("CT", "14"), ("CT", "15")])

    def test_chunks_d_un_meme_article_fusionnes_dans_l_ordre(self):
        out = select_sources([hit(1, 0.03), hit(0, 0.02)], INDEX)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["texte"], "CT14 début\nCT14 suite")
        self.assertEqual(out[0]["rrf_score"], 0.03)

    def test_une_faq_est_remplacee_par_l_article_qu_elle_cite(self):
        out = select_sources([hit(4, 0.03)], INDEX)
        self.assertEqual([(s["metadata"]["code"], s["metadata"]["article"]) for s in out], [("CT", "15")])
        self.assertEqual(out[0]["texte"], "CT15 texte")           # le texte de loi, pas la réponse de la FAQ
        self.assertEqual(out[0]["metadata"]["type"], "article")   # jamais « faq » : pas de « [FAQ, art. 4] »
        self.assertTrue(out[0]["via_faq"])

    def test_faq_sans_article_retrouvable_ignoree(self):
        self.assertEqual(select_sources([hit(6, 0.05)], INDEX), [])

    def test_faq_et_article_identiques_ne_comptent_qu_une_fois(self):
        out = select_sources([hit(4, 0.04), hit(2, 0.03)], INDEX)
        self.assertEqual(len(out), 1)
        self.assertFalse(out[0]["via_faq"])
        self.assertEqual(out[0]["rrf_score"], 0.04)

    def test_passage_reellement_trouve_prime_sur_l_apercu_de_la_faq(self):
        out = select_sources([hit(4, 0.04), hit(2, 0.03)], INDEX)
        self.assertEqual(out[0]["texte"], "CT15 texte")

    def test_limite_du_nombre_d_articles_et_ordre_de_pertinence(self):
        hits = [hit(3, 0.05), hit(0, 0.04), hit(2, 0.03)]
        out = select_sources(hits, INDEX, max_articles=2)
        self.assertEqual([s["metadata"]["article"] for s in out], ["2", "14"])

    def test_budget_de_caracteres_garde_au_moins_le_meilleur(self):
        out = select_sources([hit(3, 0.05), hit(0, 0.04)], INDEX, max_chars=3)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["metadata"]["article"], "2")

    def test_budget_saute_un_article_trop_long_et_prend_le_suivant(self):
        metas = [dict(m) for m in METAS]
        docs = list(DOCS)
        docs[2] = "x" * 500
        index = build_article_index(IDS, docs, metas)
        hits = [
            {"index": 3, "chunk_id": IDS[3], "texte": docs[3], "metadata": metas[3], "rrf_score": 0.05},
            {"index": 2, "chunk_id": IDS[2], "texte": docs[2], "metadata": metas[2], "rrf_score": 0.04},
            {"index": 0, "chunk_id": IDS[0], "texte": docs[0], "metadata": metas[0], "rrf_score": 0.03},
        ]
        out = select_sources(hits, index, max_articles=3, max_chars=100)
        self.assertEqual([s["metadata"]["article"] for s in out], ["2", "14"])

    def test_entree_vide(self):
        self.assertEqual(select_sources([], INDEX), [])


if __name__ == "__main__":
    unittest.main()
