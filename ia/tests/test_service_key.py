"""python -m unittest discover -s tests -v   (à lancer depuis la racine du projet)"""
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.service_key import AuthError, check_service_key

KEY = "cle-de-service-de-test-0123456789"


class CheckServiceKey(unittest.TestCase):
    def test_bonne_cle(self):
        check_service_key(KEY, expected=KEY)  # ne lève rien

    def test_refus(self):
        for name, provided in {
            "absente": None, "vide": "", "fausse": "autre-cle",
            "préfixe seulement": KEY[:-1], "plus longue": KEY + "x", "casse différente": KEY.upper(),
        }.items():
            with self.subTest(name):
                with self.assertRaises(AuthError):
                    check_service_key(provided, expected=KEY)

    def test_serveur_sans_cle_refuse_tout(self):
        for provided in (KEY, "", None):
            with self.subTest(provided):
                with self.assertRaises(AuthError):
                    check_service_key(provided, expected="")

    def test_cle_lue_dans_l_environnement(self):
        os.environ["AI_API_KEY"] = KEY
        try:
            check_service_key(KEY)
            with self.assertRaises(AuthError):
                check_service_key("autre")
        finally:
            del os.environ["AI_API_KEY"]
        with self.assertRaises(AuthError):  # variable absente : tout est refusé
            check_service_key(KEY)

    def test_caracteres_non_ascii(self):
        check_service_key("clé-é", expected="clé-é")
        with self.assertRaises(AuthError):
            check_service_key("clé-e", expected="clé-é")


if __name__ == "__main__":
    unittest.main()
