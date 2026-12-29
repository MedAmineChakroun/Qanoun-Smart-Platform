"""Réponse rédigée : appel de Gemini et d'Ollama (faux serveurs stricts), contrôle des articles cités, repli sur les extraits."""
import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.answer_check import check_citations, citations, hide_personal_data, is_refusal  # noqa: E402
from src.follow_up import is_follow_up, search_text  # noqa: E402
from src.llm import LLMGemini, LLMOllama, ModelError, clean_answer, make_llm  # noqa: E402
from src.pipeline import RAGPipeline  # noqa: E402
from tests.test_pipeline import INDEX  # noqa: E402

KEY = "cle-gemini-de-test"
GOOD = "Il faut avoir dix-huit ans révolus [Code du statut personnel, art. 5]."


class FakeServer:
    """Répond comme la documentation de Google ou d'Ollama ; refuse un champ inconnu ou mal écrit."""

    def __init__(self, reply):
        self.reply, self.calls = reply, []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                outer.calls.append((self.path, dict(self.headers), body))
                status, data = outer.reply(self.path, dict(self.headers), body)
                raw = json.dumps(data).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


def google(text=GOOD, finish="stop", down=()):
    def reply(path, headers, body):
        if path != "/chat/completions" or set(body) - {"model", "messages", "reasoning_effort", "max_tokens"}:
            return 400, [{"error": {"code": 400, "message": "Invalid JSON payload received.", "status": "INVALID_ARGUMENT"}}]
        if headers.get("Authorization") != f"Bearer {KEY}":
            return 400, [{"error": {"code": 400, "message": "API key not valid. Please pass a valid API key.", "status": "INVALID_ARGUMENT"}}]
        if body["model"] in down:
            return 429, [{"error": {"code": 429, "message": "You exceeded your current quota.", "status": "RESOURCE_EXHAUSTED"}}]
        return 200, {"object": "chat.completion", "choices": [{"index": 0, "finish_reason": finish, "message": {"role": "assistant", "content": text}}]}
    return reply


def ollama(text=GOOD, installed="qwen3.5:4b"):
    def reply(path, headers, body):
        if path != "/api/chat" or set(body) - {"model", "messages", "stream", "think", "keep_alive", "options"}:
            return 400, {"error": "invalid request"}
        if body["model"] != installed:
            return 404, {"error": f"model '{body['model']}' not found"}
        return 200, {"model": installed, "message": {"role": "assistant", "content": text}, "done": True, "done_reason": "stop"}
    return reply


class WithServer(unittest.TestCase):
    def serve(self, reply):
        server = FakeServer(reply)
        self.addCleanup(server.close)
        return server

    def gemini(self, server, key=KEY, models=("a", "b")):
        return LLMGemini(key, list(models), timeout=5, url=f"{server.url}/chat/completions")


class Models(WithServer):
    MESSAGES = [{"role": "user", "content": "Bonjour"}]

    def test_gemini(self):
        server = self.serve(google())
        self.assertEqual(self.gemini(server).generate_chat(self.MESSAGES), GOOD)
        self.assertEqual(server.calls[0][2]["model"], "a")

    def test_gemini_quota_epuise_le_second_modele_repond(self):
        server = self.serve(google(down=("a",)))
        self.assertEqual(self.gemini(server).generate_chat(self.MESSAGES), GOOD)
        self.assertEqual([c[2]["model"] for c in server.calls], ["a", "b"])

    def test_gemini_cle_refusee_message_clair_sans_la_cle(self):
        server = self.serve(google())
        with self.assertRaisesRegex(ModelError, "Google refuse cette clé.*API key not valid") as caught:
            self.gemini(server, key="mauvaise-cle-secrete").generate_chat(self.MESSAGES)
        self.assertNotIn("mauvaise-cle-secrete", str(caught.exception))
        self.assertEqual(len(server.calls), 1)

    def test_gemini_quota_epuise_partout(self):
        with self.assertRaisesRegex(ModelError, "quota gratuit épuisé"):
            self.gemini(self.serve(google(down=("a", "b")))).generate_chat(self.MESSAGES)

    def test_gemini_reponse_bloquee_ou_vide(self):
        with self.assertRaisesRegex(ModelError, "content_filter"):
            self.gemini(self.serve(google(text=None, finish="content_filter"))).generate_chat(self.MESSAGES)

    def test_ollama_sans_reflexion_et_sans_flux(self):
        server = self.serve(ollama())
        self.assertEqual(LLMOllama("qwen3.5:4b", server.url, 5).generate_chat(self.MESSAGES), GOOD)
        body = server.calls[0][2]
        self.assertIs(body["think"], False)
        self.assertIs(body["stream"], False)

    def test_ollama_messages_utiles(self):
        server = self.serve(ollama())
        with self.assertRaisesRegex(ModelError, "ollama pull absent"):
            LLMOllama("absent", server.url, 5).generate_chat(self.MESSAGES)
        with self.assertRaisesRegex(ModelError, "ouvrez l'application Ollama"):
            LLMOllama("qwen3.5:4b", "http://127.0.0.1:9", 5).generate_chat(self.MESSAGES)

    def test_choix(self):
        self.assertIsNone(make_llm(""))
        self.assertEqual(make_llm("gemini", "cle", ["m"]).name, "gemini")
        self.assertEqual(make_llm("Ollama", ollama_model="m", ollama_url="http://x").name, "ollama")
        for args in (("gemini", ""), ("autre",)):
            with self.assertRaises(ModelError):
                make_llm(*args)

    def test_reflexion_retiree_et_reponse_coupee_signalee(self):
        self.assertEqual(clean_answer("<think>je réfléchis</think>\nRéponse."), "Réponse.")
        self.assertEqual(clean_answer("<think>jamais fini"), "")
        self.assertEqual(clean_answer("Première phrase entière. Seconde phra", truncated=True), "Première phrase entière. […]")


def source(code, article, text="Texte."):
    return {"metadata": {"code": code, "article": article}, "texte": text}


class Citations(unittest.TestCase):
    def test_formes_reconnues(self):
        self.assertEqual(citations("Voir [Code du travail, art. 14-bis] et l'article 21 ter."), [("CT", "14-bis"), (None, "21-ter")])
        self.assertEqual(citations("[Code du travail, art. 5, 6 et 7]"), [("CT", "5"), ("CT", "6"), ("CT", "7")])
        self.assertEqual(citations("[مجلة الشغل، الفصل 14 ثالثا] والفصل ٢٣"), [("CT", "14-ter"), (None, "23")])
        self.assertEqual(citations("Un départ de 3 jours, partir à 18 ans."), [])

    def test_seulement_les_articles_cites_dans_l_ordre(self):
        sources = [source("CP", "227"), source("CSP", "5"), source("CSP", "46")]
        cited, unknown = check_citations("[Code du statut personnel, art. 46] puis [Code du statut personnel, art. 5]", sources)
        self.assertEqual([s["metadata"]["article"] for s in cited], ["46", "5"])
        self.assertEqual(unknown, [])

    def test_article_invente_ou_mauvais_code(self):
        sources = [source("CSP", "5")]
        self.assertEqual(check_citations("[Code du statut personnel, art. 999]", sources), ([], ["999"]))
        self.assertEqual(check_citations("[Code pénal, art. 5]", sources), ([], ["5"]))

    def test_renvoi_ecrit_dans_un_article_fourni(self):
        sources = [source("CT", "21", "Sauf cas prévu à l'article 14 ci-dessus.")]
        cited, unknown = check_citations("[Code du travail, art. 21], qui renvoie à l'article 14.", sources)
        self.assertEqual((len(cited), unknown), (1, []))

    def test_refus_du_modele(self):
        self.assertTrue(is_refusal("Je ne trouve pas de réponse dans les textes juridiques disponibles."))
        self.assertTrue(is_refusal("لا أجد إجابة في النصوص القانونية المتاحة."))
        self.assertFalse(is_refusal(GOOD))

    def test_donnees_personnelles_masquees(self):
        masked = hide_personal_data("Je suis au 22 123 456, CIN 09876543, a.b@exemple.tn, +216 98.765.432")
        self.assertNotRegex(masked, r"\d{3}|@")
        for kept in ("Une dette de 10 000 000 dinars", "article 14 du 21 février 1994", "un salaire de 1200 dinars"):
            self.assertEqual(hide_personal_data(kept), kept)


class Script:
    """Modèle qui donne ses réponses dans l'ordre et note ce qu'il a reçu."""
    name, external, serial, max_articles, max_chars = "test", True, False, 15, 30000

    def __init__(self, *answers):
        self.answers, self.seen = list(answers), []

    def generate_chat(self, messages, max_tokens=900, temperature=0.2):
        self.seen.append(messages)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


class Written(unittest.TestCase):
    QUESTION = "À quel âge peut-on se marier ?"

    def ask(self, *answers, question=None):
        self.llm = Script(*answers)
        self.pipe = RAGPipeline(INDEX, min_coverage=0.42, llm=self.llm)
        return self.pipe.ask(question or self.QUESTION)

    def test_reponse_et_seulement_les_articles_utiles(self):
        r = self.ask(GOOD)
        self.assertEqual((r["mode"], r["answer"]), ("redige", GOOD))
        self.assertEqual([s["metadata"]["article"] for s in r["sources"]], ["5"])   # ni CP 227 ni CP 228
        self.assertGreater(self.llm.seen[0][1]["content"].count("---"), 6)          # mais le modèle a lu plus d'articles

    def test_article_invente_seconde_tentative_puis_extraits(self):
        r = self.ask("Selon [Code pénal, art. 9999].", GOOD)
        self.assertEqual((r["mode"], len(self.llm.seen)), ("redige", 2))
        r = self.ask("Selon [Code pénal, art. 9999].", "Dix-huit ans, c'est sûr.")
        self.assertEqual((r["mode"], len(self.llm.seen)), ("extraits", 2))
        self.assertIn("réponse fiable", r["answer"])
        self.assertNotIn("9999", r["answer"])

    def test_panne_du_modele_les_articles_restent(self):
        r = self.ask(ModelError("quota épuisé", 429))
        self.assertEqual((r["mode"], len(r["sources"])), ("extraits", 3))
        self.assertIn("pour le moment", r["answer"])
        self.assertNotIn("quota", r["answer"])
        self.assertEqual(self.pipe.last_error, "quota épuisé")

    def test_le_modele_ne_trouve_pas(self):
        self.assertIn("ne répondent pas directement", self.ask("Je ne trouve pas de réponse dans les textes juridiques disponibles.")["answer"])

    def test_question_courte_hors_sujet_refusee_par_le_modele(self):
        r = self.ask("Je ne trouve pas de réponse dans les textes juridiques disponibles.", question="Quelle est la recette du couscous ?")
        self.assertEqual((r["mode"], r["sources"]), ("hors_sujet", []))

    def test_hors_sujet_n_appelle_pas_le_modele(self):
        self.assertEqual(self.ask(question="Comment planter des tomates sur un balcon ?")["mode"], "hors_sujet")
        self.assertEqual(self.llm.seen, [])

    def test_numero_masque_avant_envoi(self):
        self.ask(GOOD, question="À quel âge peut-on se marier ? 22 123 456, a.b@exemple.tn")
        sent = json.dumps(self.llm.seen[0], ensure_ascii=False)
        self.assertNotIn("22 123 456", sent)
        self.assertNotIn("a.b@exemple.tn", sent)
        self.assertIn("[numéro]", sent)

    def test_arabe_entete_et_consignes(self):
        r = self.ask("ثمانية عشر عاما [مجلة الأحوال الشخصية، الفصل 5].", question="ما هو سن الزواج؟")
        self.assertEqual((r["mode"], r["lang"], r["sources"][0]["metadata"]["article"]), ("redige", "ar", "5"))
        self.assertIn("[مجلة الأحوال الشخصية، الفصل 5]", self.llm.seen[0][1]["content"])


class Conversation(unittest.TestCase):
    HISTORY = [{"question": "À quel âge peut-on se marier ?", "answer": GOOD}]

    def test_forme_des_questions(self):
        for text in ("Et avec l'accord du juge ?", "Pourquoi ?", "Et dans ce cas, quel délai ?", "Explique plus simplement", "وإذا رفض القاضي؟", "ولماذا؟", "اشرح لي ذلك"):
            self.assertTrue(is_follow_up(text), text)
        for text in ("Quelle est la peine pour un vol ?", "Mon employeur m'a licencié sans préavis", "Quelle est la recette du couscous ?",
                     "وصية الأب لابنه", "وكالة البيع", "ما هو سن الزواج؟", "Combien de jours de congé payé par an ?"):
            self.assertFalse(is_follow_up(text), text)

    def test_la_recherche_remonte_jusqu_a_la_question_complete(self):
        history = [{"question": "Ancienne question", "answer": ""}, {"question": "À quel âge peut-on se marier ?", "answer": ""},
                   {"question": "Et pour une femme ?", "answer": ""}]
        self.assertEqual(search_text("Et sinon ?", history), "À quel âge peut-on se marier ? Et pour une femme ? Et sinon ?")

    def test_sans_modele(self):
        pipe = RAGPipeline(INDEX, min_coverage=0.42)
        question = "Et avec l'accord du tuteur ?"
        articles = [(s["metadata"]["code"], s["metadata"]["article"]) for s in pipe.ask(question, history=self.HISTORY)["sources"]]
        self.assertTrue(any(code == "CSP" for code, _ in articles), articles)
        # une nouvelle question complète n'est pas mélangée avec la précédente
        alone = pipe.ask("Quelle est la peine pour un vol ?")
        self.assertEqual(pipe.ask("Quelle est la peine pour un vol ?", history=self.HISTORY), alone)

    def test_avec_modele_la_discussion_est_donnee_et_masquee(self):
        llm = Script(GOOD)
        pipe = RAGPipeline(INDEX, min_coverage=0.42, llm=llm)
        history = [{"question": "À quel âge peut-on se marier ? Je suis au 22 123 456", "answer": GOOD}]
        r = pipe.ask("Et si le juge refuse ?", history=history)
        self.assertEqual((r["mode"], r["sources"][0]["metadata"]["article"]), ("redige", "5"))
        sent = llm.seen[0][1]["content"]
        self.assertIn("DISCUSSION PRÉCÉDENTE", sent)
        self.assertNotIn("22 123 456", sent)
        self.assertLess(sent.index("DISCUSSION PRÉCÉDENTE"), sent.index("QUESTION : Et si le juge refuse ?"))

    def test_hors_sujet_apres_une_vraie_question(self):
        llm = Script()
        pipe = RAGPipeline(INDEX, min_coverage=0.42, llm=llm)
        self.assertEqual(pipe.ask("Comment planter des tomates sur un balcon ?", history=self.HISTORY)["mode"], "hors_sujet")
        self.assertEqual(llm.seen, [])


if __name__ == "__main__":
    unittest.main()
