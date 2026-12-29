"""Service complet sur les vraies données, sans gros modèle : recherche, langue, hors sujet, API et clé de service."""
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

import ingest  # noqa: E402
from src.prompt import add_warnings, build_context, build_extract_answer  # noqa: E402
from src.pipeline import RAGPipeline  # noqa: E402

_TMP = tempfile.TemporaryDirectory()
INDEX = Path(_TMP.name)
ingest.build(INDEX, vectors=False)


class FakeLLM:
    """Renvoie le prompt reçu : permet de vérifier ce que le modèle verrait."""

    max_articles, max_chars = 4, 3200

    def generate_chat(self, messages, max_tokens=900, temperature=0.2):
        return messages[-1]["content"]


def first(result):
    meta = result["sources"][0]["metadata"]
    return meta["code"], meta["article"]


class Pipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pipe = RAGPipeline(INDEX, min_coverage=0.42)

    def test_question_francaise(self):
        r = self.pipe.ask("À quel âge peut-on se marier ?")
        self.assertEqual((r["mode"], r["lang"], first(r)), ("extraits", "fr", ("CSP", "5")))
        self.assertIn("Code du statut personnel, art. 5", r["answer"])

    def test_question_arabe_texte_arabe(self):
        r = self.pipe.ask("ما هو سن الزواج؟")
        self.assertEqual((r["lang"], first(r)), ("ar", ("CSP", "5")))
        self.assertEqual(r["sources"][0]["metadata"]["langue"], "ar")
        self.assertIn("مجلة الأحوال الشخصية، الفصل 5", r["answer"])

    def test_code_penal_en_francais_et_en_arabe(self):
        for question in ("Quelle est la peine pour un vol ?", "ما هي عقوبة السرقة؟"):
            codes = [s["metadata"]["code"] for s in self.pipe.ask(question)["sources"]]
            self.assertIn("CP", codes, question)

    def test_hors_sujet_refuse_sans_source(self):
        for question in ("Quelle est la capitale de l'Australie ?", "Comment planter des tomates sur un balcon ?", "احك لي نكتة"):
            r = self.pipe.ask(question)
            self.assertEqual((r["mode"], r["sources"]), ("hors_sujet", []), question)

    def test_jamais_plus_de_4_articles_ni_de_faq(self):
        for question in ("licenciement abusif indemnité", "حقوق العامل", "société anonyme"):
            sources = self.pipe.retrieve(question)
            self.assertLessEqual(len(sources), 4)
            self.assertTrue(all(s["metadata"]["type"] == "article" for s in sources))
            keys = [(s["metadata"]["code"], s["metadata"]["article"]) for s in sources]
            self.assertEqual(len(keys), len(set(keys)))

    def test_prompt_du_modele(self):
        r = RAGPipeline(INDEX, min_coverage=0.42, llm=FakeLLM()).ask("ما هو سن الزواج؟")
        self.assertEqual(r["mode"], "redige")
        self.assertIn("[مجلة الأحوال الشخصية، الفصل 5]", r["answer"])
        self.assertIn("السؤال: ما هو سن الزواج؟", r["answer"])

    def test_index_absent_message_clair(self):
        with self.assertRaisesRegex(FileNotFoundError, "scripts/ingest.py"):
            RAGPipeline(INDEX / "vide")


try:
    from fastapi.testclient import TestClient
except (ImportError, RuntimeError):
    TestClient = None


@unittest.skipUnless(TestClient, "httpx absent (pip install httpx) : test de l'API ignoré")
class Api(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["AI_API_KEY"] = "cle-de-test-suffisamment-longue-0123456789"
        import api

        api.INDEX_DIR = INDEX
        api.LLM_GGUF_PATH = INDEX / "absent.gguf"
        api.LLM_FOURNISSEUR = ""   # les tests n'appellent jamais le modèle réglé dans ia/.env
        cls.client = TestClient(api.app)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def ask(self, question, key="cle-de-test-suffisamment-longue-0123456789"):
        headers = {"X-Api-Key": key} if key else {}
        return self.client.post("/ask", json={"question": question, "conversation_id": "1"}, headers=headers)

    def test_sante(self):
        body = self.client.get("/health").json()
        self.assertEqual((body["status"], body["cle_configuree"]), ("ok", True))

    def test_cle_obligatoire(self):
        self.assertEqual(self.ask("divorce", key=None).status_code, 401)
        self.assertEqual(self.ask("divorce", key="mauvaise").status_code, 401)

    def test_reponse_conforme_au_contrat_du_site(self):
        body = self.ask("À quel âge peut-on se marier ?").json()
        self.assertEqual(set(body), {"answer", "sources", "lang", "mode"})
        self.assertEqual({k: body["sources"][0][k] for k in ("code", "article", "type")},
                         {"code": "CSP", "article": "5", "type": "article"})

    def test_conversation_suivie(self):
        headers = {"X-Api-Key": "cle-de-test-suffisamment-longue-0123456789"}
        turn = {"question": "À quel âge peut-on se marier ?", "answer": "Dix-huit ans."}
        body = {"question": "Et avec l'accord du tuteur ?", "history": [turn]}
        response = self.client.post("/ask", json=body, headers=headers)
        self.assertEqual(response.json()["sources"][0]["code"], "CSP")
        self.assertEqual(self.client.post("/ask", json={**body, "history": [turn] * 3}, headers=headers).status_code, 422)

    def test_question_vide_refusee(self):
        self.assertEqual(self.ask("a").status_code, 422)


class RecentLaws(unittest.TestCase):
    META = {"code": "CT", "article": "28", "langue": "fr", "type": "article",
            "modif": {"etat": "remplace", "loi_fr": "loi n° 2025-9 du 21 mai 2025", "loi_ar": "القانون عدد 9 لسنة 2025", "url": "https://exemple.tn"}}

    def test_avertissement_dans_les_deux_modes_et_les_deux_langues(self):
        source = {"metadata": self.META, "texte": "Ancien texte."}
        for lang, word in (("fr", "ancienne version"), ("ar", "الصيغة القديمة")):
            self.assertIn(word, build_extract_answer([source], lang))
            self.assertIn(word, add_warnings("Réponse du modèle.", [source], lang))
        self.assertIn("ANCIENNE VERSION", build_context([source]))

    def test_une_seule_langue_dans_la_reponse(self):
        source = {"texte": "نص عربي", "metadata": {"code": "CP", "article": "227", "langue": "ar"}}
        answer = build_extract_answer([source], "fr")
        self.assertNotIn("نص عربي", answer)
        self.assertIn("seulement en arabe", answer)
        self.assertIn("نص عربي", build_extract_answer([source], "ar"))

    def test_rien_si_article_inchange(self):
        source = {"metadata": {**self.META, "modif": None}, "texte": "Texte."}
        self.assertEqual(add_warnings("Réponse.", [source]), "Réponse.")


if __name__ == "__main__":
    unittest.main()
