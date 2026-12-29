# Dataset – Codes juridiques tunisiens (éditions IORT)

Projet Qanounai – livrables du Data Collector (A1 à A7). Source : PDF officiels de l'IORT fournis par l'équipe.

## Fichiers
| Fichier | Contenu |
|---|---|
| `articles_en_vigueur.jsonl` | 3 504 articles en vigueur (recommandé pour RAG / NLP) |
| `articles_tous_codes.json / .jsonl / .csv` | 3 538 entrées, abrogés compris (colonne `statut`) |
| `*_organise.pdf` | Un PDF lisible par code (sommaire, hiérarchie, sans abrogés) |
| `A1_registre_des_sources.xlsx` | Registre des sources + contrôle de complétude |
| `A6_faq_juridique_brouillon.csv / .jsonl` | 171 questions-réponses sourcées (**brouillon, à valider par un juriste**) |
| `A7_procedure_mise_a_jour.md` | Procédure de mise à jour périodique |

## Colonnes du dataset
id (stable, ex. COC-153), code, code_name, article, article_num, livre, titre, chapitre, section, sous_section, statut, note_modification, derniere_modification_ref, texte, nb_mots, langue, source_file, edition_date

## Articles en vigueur par code
COC 1 396 | CCOM 583 | CT 477 | CPCC 461 | CPP 369 | CSP 218

## Limites connues
- Extraction automatique : quelques notes de bas de page ou intertitres peuvent subsister dans `texte`.
- Les numéros d'articles absents correspondent à des plages abrogées (voir l'onglet « Contrôle complétude »).
- 11 articles sont encore incomplets en français : ils sont listés dans `corrections.json` (`fr_incomplet`).
- Droits de réutilisation des textes (mention « Tous droits réservés IORT ») : à vérifier avant publication.
- La FAQ est un brouillon : validation juridique obligatoire avant usage.

## Fichiers ajoutés le 24 décembre 2026
| Fichier | Contenu |
|---|---|
| `articles_ar.jsonl` | 4 332 textes arabes officiels (IORT), 8 codes ; `a_jour: false` = modifié depuis l'édition arabe, non affiché |
| `articles_fr_ajouts.jsonl` | 1 136 textes français : sociétés commerciales (490), pénal (337), statut personnel (218) et 91 articles réparés dans les autres codes. Ils complètent ou remplacent ceux du jeu de données |
| `codes.json` | nom, promulgation, entrée en vigueur et date d'édition de chaque code |
| `modifications.json` | articles abrogés, remplacés ou modifiés par une loi postérieure à l'édition |
| `titres_fr.json` | titres officiels en français des premiers articles de cinq codes, avec leur source |
| `corrections.json` | corrections documentées : articles incomplets, textes écartés à la main (`ar_perime`, `fr_perime`) |

Entrée en vigueur non trouvée : Code de procédure pénale, Code des sociétés commerciales (champ vide, rien n'est affiché).
