# Service de réponse (FastAPI)

Reçoit une question de l'API ASP.NET, trouve les articles de loi, renvoie une réponse et ses sources. Installation et lancement : voir `GUIDE.md` à la racine.

## Étapes d'une question
1. **Analyse** (`src/query_expand.py`) : le glossaire `data/glossaire_ar_fr.json` relie mots arabes, termes français et langage courant.
2. **Recherche** (`src/retriever.py`) : BM25 (mots-clés), plus vecteurs e5 s'ils sont installés, puis fusion par article.
3. **Reclassement** (`src/coverage.py`) : les articles qui contiennent le plus de notions de la question passent devant.
4. **Hors sujet** : sous le seuil `SEUIL_COUVERTURE`, le service répond qu'il ne trouve pas.
5. **Réponse** (`src/llm.py`, `src/prompt.py`) : rédigée par Gemini ou Ollama (réglé par `6-reponses.bat`), sinon extraits de loi mot à mot.
6. **Contrôle** (`src/answer_check.py`) : une réponse qui ne cite aucun article, ou un article absent des textes trouvés, est remplacée par les extraits.

 Un article changé par une loi récente porte un avertissement.

## Route
`POST /ask`, en-tête `X-Api-Key` : `{ "question": "…", "conversation_id": "…", "history": [{ "question": "…", "answer": "…" }] }` (`history` : les deux derniers échanges au plus, facultatif) renvoie `{ answer, sources: [{ code, article, type, extrait }], lang, mode }`.
`mode` vaut `redige`, `extraits` ou `hors_sujet`. `GET /health` est ouvert.

## Commandes utiles (dans `ia/`, avec `.venv\Scripts\python`)
| Commande | Rôle |
|---|---|
| `scripts/ingest.py [--sans-vecteurs]` | reconstruit l'index |
| `scripts/eval_selection.py` | mesure la qualité de la recherche et compare le nombre d'articles |
| `scripts/calibrer_seuil.py` | aide à choisir le seuil de pertinence |
| `scripts/mesurer_temps.py --threads 4 6 8` | temps de réponse sur cet ordinateur |
| `-m unittest discover -s tests` | 79 tests |
| `scripts/essayer_reponse.py "Question"` | montre la réponse du modèle réglé, ou la raison de l'échec |

Le glossaire se modifie dans `frontend/src/data/glossaireArFr.js`, puis `node tools/export-glossary.mjs ../ia/data/glossaire_ar_fr.json` depuis `frontend/`.
