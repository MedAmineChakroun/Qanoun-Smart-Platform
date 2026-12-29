"""Vérifie le chargeur et le chunker sur les VRAIES données (ignoré si data/raw est absent)."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from src.chunker import chunk_all
from src.data_loader import _is_repealed, load_all_articles, load_faq

RAW = ROOT / "data" / "raw"


class Loader(unittest.TestCase):
    def test_statut_abroge_reconnu(self):
        self.assertTrue(_is_repealed({"statut": "abrogé"}))
        self.assertTrue(_is_repealed({"statut": "Abrogé"}))
        self.assertTrue(_is_repealed({"statut": "abroge"}))
        self.assertFalse(_is_repealed({"statut": "en vigueur"}))
        self.assertFalse(_is_repealed({}))


@unittest.skipUnless((RAW / "articles_en_vigueur.jsonl").exists(), "données absentes")
class RealData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.articles = load_all_articles(RAW)
        cls.faq = load_faq(RAW)
        cls.chunks = chunk_all(cls.articles, cls.faq, 1500)

    def test_corpus_bilingue_sans_doublon(self):
        french = [a for a in self.articles if a["langue"] == "fr"]
        arabic = [a for a in self.articles if a["langue"] == "ar"]
        self.assertEqual((len(french), len(arabic)), (4294, 4279))
        for part in (french, arabic):
            self.assertEqual(len({(a["code"], a["article"]) for a in part}), len(part))

    def test_correction_documentee_appliquee(self):
        self.assertNotIn(("CCOM", "465"), {(a["code"], a["article"]) for a in self.articles})  # abrogé : corrections.json

    def test_textes_tronques_remplaces(self):
        text = next(a["texte"] for a in self.articles if (a["code"], a["article"], a["langue"]) == ("CSP", "21", "fr"))
        self.assertIn("emprisonnement de six mois", text)  # phrase perdue dans la première extraction
        self.assertNotIn(("CT", "335"), {(a["code"], a["article"]) for a in self.articles})

    def test_texte_arabe_perime_non_charge(self):
        arabic = {(a["code"], a["article"]) for a in self.articles if a["langue"] == "ar"}
        self.assertNotIn(("CCOM", "444"), arabic)  # modifié en 2019, après l'édition arabe

    def test_texte_depasse_dans_une_seule_langue(self):
        keys = {(a["code"], a["article"], a["langue"]) for a in self.articles}
        self.assertNotIn(("CP", "218", "fr"), keys)  # édition française de 2012, article modifié en 2017
        self.assertIn(("CP", "218", "ar"), keys)
        self.assertNotIn(("COC", "7", "ar"), keys)  # édition arabe de 2010 : majorité à 20 ans
        self.assertIn(("COC", "7", "fr"), keys)

    def test_lois_recentes(self):
        keys = {(a["code"], a["article"]) for a in self.articles}
        self.assertFalse(("CCOM", "359") in keys)  # abrogé par la loi n° 2024-41 (chèques)
        changed = [a for a in self.articles if a.get("modif")]
        self.assertEqual(len({(a["code"], a["article"]) for a in changed}), 23)
        ct28 = next(a for a in changed if (a["code"], a["article"]) == ("CT", "28"))
        self.assertIn("2025-9", ct28["modif"]["loi_fr"])

    def test_chaque_faq_cite_un_article_retrouvable(self):
        keys = {(c["code"].upper(), str(c["article"]).lower()) for c in self.chunks if c["type"] == "article"}
        faq_chunks = [c for c in self.chunks if c["type"] == "faq"]
        self.assertEqual(len(faq_chunks), len(self.faq))
        for c in faq_chunks:
            key = (c["ref_code"].upper(), c["ref_article"].lower())
            self.assertTrue(key in keys, f"{c['chunk_id']} cite {key}, absent du corpus")

    def test_chaque_article_a_au_moins_un_chunk(self):
        got = {(c["code"], c["article"]) for c in self.chunks if c["type"] == "article"}
        self.assertEqual(len(got), 4317)


if __name__ == "__main__":
    unittest.main()
