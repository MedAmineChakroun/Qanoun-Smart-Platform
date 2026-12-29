"""Mêmes cas que tools/arabic-search.test.mjs (fichier tests/fixtures/expand-cases.json, copié du frontend)."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from src.query_expand import expand_for_bm25, french_terms, load_glossary, word_forms
from src.tokenizer_ar import tokenize

CASES = json.loads((ROOT / "tests" / "fixtures" / "expand-cases.json").read_text(encoding="utf-8"))


class QueryExpand(unittest.TestCase):
    def test_memes_resultats_que_le_frontend(self):
        glossary = load_glossary()
        for case in CASES:
            with self.subTest(case["q"]):
                a = glossary.analyze(case["q"])
                self.assertEqual(a.terms, case["terms"])
                self.assertEqual(a.ignored, case["ignored"])
                self.assertEqual(a.article, case["article"])
                self.assertEqual(a.code, case["code"])

    def test_prefixes(self):
        self.assertIn("عقد", word_forms("بالعقد"))
        self.assertIn("طلاق", word_forms("وللطلاق"))

    def test_question_francaise_inchangee(self):
        q = "Quel est le délai de préavis ?"
        self.assertEqual(french_terms(q), [])
        self.assertEqual(expand_for_bm25(q), q)

    def test_question_arabe_ajoute_les_termes_francais(self):
        out = expand_for_bm25("ما هي مدة الإشعار المسبق قبل الطرد؟")
        self.assertTrue(out.startswith("ما هي مدة"))
        for word in tokenize("préavis licenciement"):
            self.assertIn(word, out)

    def test_debut_de_mot_remplace_par_les_mots_indexes(self):
        vocab = {"licenciement", "licencie", "preavis", "delai", "contrat"}
        out = expand_for_bm25("الطرد", vocab=vocab, tokenize=tokenize)
        self.assertIn("licenciement", out)
        self.assertIn("licencie", out)
        self.assertNotIn(" licenci ", f" {out} ")


    def test_sens_francais_vers_arabe(self):
        groups = {g.label: g.ar for g in load_glossary().analyze("Quelle est la peine pour un vol ?").groups}
        self.assertIn("سرقة", groups["vol"])
        self.assertIn("عقوبة", groups["peine"])


if __name__ == "__main__":
    unittest.main()
