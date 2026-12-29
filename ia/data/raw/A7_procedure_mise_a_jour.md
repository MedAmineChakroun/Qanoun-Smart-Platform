# A7 – Procédure de mise à jour périodique des textes juridiques (Qanounai)

**Responsable :** Data Collector | **Fréquence recommandée :** tous les trimestres + après chaque publication importante au JORT

## 1. Veille (1 à 2 h)
1. Consulter le site de l'IORT (www.iort.gov.tn) : rubrique « codes juridiques », vérifier la **date d'édition** de chaque code.
2. Comparer avec la colonne `edition_date` du registre `A1_registre_des_sources.xlsx`.
3. Consulter les nouveaux numéros du JORT pour les lois/décrets modifiant les codes suivis (travail, commerce, famille, procédure).
4. Si rien de nouveau : noter la date de contrôle dans le registre (colonne Remarques), fin de procédure.

## 2. Collecte
1. Télécharger le PDF officiel mis à jour ; conserver l'ancienne version dans `archives/AAAA-MM-JJ/`.
2. Mettre à jour le registre : date d'édition, dernière révision citée, droits de réutilisation (rester prudent : « à vérifier » tant que non confirmé).

## 3. Traitement (scripts dans `scripts/`)
Ordre d'exécution (adapter les chemins en tête des scripts) :
1. `pdftotext <fichier>.pdf txt/<clé>.txt` puis `clean.py` : retrait des filigranes et numéros de page.
2. `parse.py` : découpage article par article + hiérarchie (livre/titre/chapitre/section).
3. `build.py` puis `final.py` : statut (en vigueur / abrogé), identifiants stables, métadonnées, export JSON/JSONL/CSV.
4. `pdfs.py` : PDF organisés ; `reg.py` : registre + contrôle de complétude.

## 4. Contrôles qualité (obligatoires avant publication)
- [ ] Onglet « Contrôle complétude » : les numéros absents correspondent **uniquement** à des plages abrogées citées dans le texte officiel.
- [ ] Le premier article de chaque code est bien l'article 1 du code (et non un article de promulgation).
- [ ] Aucun identifiant en double (`id` unique).
- [ ] Relecture par échantillon : 20 articles par code, comparés au PDF source (relecture croisée par un autre membre).
- [ ] Les articles dont le statut change (nouveaux abrogés) sont listés dans un journal des changements.

## 5. Diffusion
1. Versionner les fichiers (Git, tag `data-vAAAA.MM`).
2. Prévenir Amine (réimport en base, B4) et Aymen (réindexation, D2).
3. Revalider la FAQ (A6) pour les articles modifiés : marquer `statut_validation = à revalider`.

## 6. Journal des changements (modèle)
| Date | Code | Articles modifiés | Source (JORT / loi) | Action |
|---|---|---|---|---|
| | | | | |

## 7. Limites connues
- Extraction automatique : de rares notes de bas de page ou intertitres peuvent subsister.
- Les plages d'articles abrogés sont enregistrées comme une seule entrée (`article` = « N (plage) »).
- Le texte officiel de référence reste celui du JORT / de l'IORT.
