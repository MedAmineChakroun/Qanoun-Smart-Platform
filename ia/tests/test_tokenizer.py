"""python -m unittest discover -s tests -v   (depuis la racine du projet)"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.tokenizer_ar import tokenize, words


class Tokenizer(unittest.TestCase):
    def test_les_mots_accentues_ne_sont_plus_coupes(self):
        # Avant la correction : « préavis » -> ['pr', 'avis'], « résiliation » -> ['siliation'], « délai » -> ['lai'].
        self.assertEqual(words("préavis de licenciement"), ["preavis", "licenciement"])
        self.assertEqual(words("résiliation du contrat"), ["resiliation", "contrat"])
        self.assertEqual(words("délai d'exécution"), ["delai", "execution"])
        self.assertEqual(words("l’obligation du débiteur"), ["obligation", "debiteur"])
        self.assertEqual(words("œuvre"), ["oeuvre"])

    def test_racines_francaises(self):
        self.assertEqual(tokenize("licencier"), tokenize("licenciements"))
        self.assertEqual(tokenize("contrats"), tokenize("contrat"))

    def test_ponctuation_arabe_separee_du_mot(self):
        # « ؟ » « ، » sont dans le bloc Unicode arabe : ils restaient collés et le dernier mot n'était jamais trouvé
        self.assertEqual(tokenize("السرقة؟"), tokenize("السرقة"))
        self.assertEqual(tokenize("الأجر، المنحة؛"), tokenize("الأجر المنحة"))

    def test_meme_mot_avec_ou_sans_accent(self):
        self.assertEqual(tokenize("Préavis"), tokenize("preavis"))

    def test_arabe_normalise(self):
        self.assertEqual(tokenize("والطلاق"), tokenize("طلاق"))
        self.assertEqual(tokenize("بالسرقة"), tokenize("السرقة"))
        self.assertEqual(tokenize("أجير"), tokenize("اجير"))
        self.assertEqual(tokenize("مسؤولية"), tokenize("مسوولية"))
        self.assertEqual(words("على المؤجر"), ["الموجر"])   # « على » est un mot vide, même après normalisation

    def test_melange(self):
        self.assertEqual(words("طلاق divorce"), ["طلاق", "divorce"])


if __name__ == "__main__":
    unittest.main()
