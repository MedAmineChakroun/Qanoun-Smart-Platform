# Site Qanoun-AI (React 18 + Vite)

Installation et lancement : voir `GUIDE.md` à la racine.

| Adresse | Contenu |
|---|---|
| `/` | accueil et lettre d'information |
| `/sign-in`, `/sign-up` | connexion ; inscription Citoyen ou Avocat |
| `/chat` | assistant (compte nécessaire) |
| `/forum`, `/forum/nouvelle`, `/forum/<n>` | questions des citoyens, réponses des avocats vérifiés |
| `/avocat/verification` | état de la vérification, saisie du code (compte Avocat) |
| `/espace`, `/espace/questions`, `/espace/favoris`, `/espace/reponses` | tableau de bord du citoyen ou de l'avocat (`reponses` : avocat) |
| `/profil` | photo, nom, mot de passe, suppression du compte |
| `/mot-de-passe-oublie`, `/nouveau-mot-de-passe`, `/lettre` | pages ouvertes depuis un e-mail |
| `/admin`, `/admin/moderation`, `/admin/avocats`, `/admin/utilisateurs`, `/admin/lettre`, `/admin/avis` | administration (compte administrateur) |
| `/confidentialite` | données personnelles et mentions légales (public) |
| `/codes`, `/codes/<code>` | textes des 8 codes, avec un filtre par mot ou par numéro ; `?q=article 14` ouvre un article |

## Commandes (dans `frontend/`)
| Commande | Rôle |
|---|---|
| `npm run dev` | lance le site |
| `npm test` | 118 tests |
| `npm run build` | version de production dans `dist/` |
| `npm run donnees` | régénère `public/data/articles.json` depuis `ia/data/raw` |
| `node tools/make-dark-css.mjs` | régénère le mode sombre après l'ajout d'une couleur |

## Où changer quoi
- **Textes de l'interface** : `src/libs/i18n/locales/fr/translation.json` et `ar/translation.json`, mêmes clés dans les deux.
- **Mots arabes reconnus** : `src/data/glossaireArFr.js`, puis `node tools/export-glossary.mjs ../ia/data/glossaire_ar_fr.json`.
- **Adresse de l'API** : `.env` (`VITE_AUTH_API_URL`), puis relancer `npm run dev`.
- **Espace personnel et administration** : `src/app/account/` et `src/app/admin/` (logique), `src/pages/account/` et `src/pages/admin/` (pages).
- **Tableaux de bord** : `src/components/board/` (menu, barre du haut, graphiques SVG), `src/app/board/boardLogic.js` (périodes, courbes), `src/styles/board.css` (couleurs claires et sombres). Mise en page inspirée du modèle Sedap, licence MIT dans `licences/`.
- **Confidentialité** : textes dans `translation.json` (`privacy`), adresse de contact dans `src/data/contact.js` (à remplir avant une ouverture au public).
- **Polices arabes** : `public/fonts/` (Noto, licence dans `NOTO-LICENCE.txt`), déclarées dans `src/styles/fonts.css`. Le site n'appelle aucun autre site.
- **Session** : jeton JWT de 60 minutes dans `localStorage`. L'historique du chat y est aussi, séparé par compte.
