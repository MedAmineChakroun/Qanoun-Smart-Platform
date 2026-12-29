# Qanoun-AI : guide pour tout lancer seule

Le projet contient les trois parties, déjà reliées entre elles.

| Dossier | Contenu | Adresse |
|---|---|---|
| `frontend/` | le site (React) | http://localhost:5173 |
| `backend/` | l'API (ASP.NET Core) : comptes, forum, chat | http://localhost:5290/swagger |
| `ia/` | le service de réponse (Python) et les textes de loi | http://127.0.0.1:8000/health |
| `outils/` | import de nouveaux PDF officiels | |
| `juriste/` | classeur à faire remplir par un juriste | |

Le navigateur parle seulement à l'API. L'API parle au service d'IA avec une clé secrète.

## 1. Installer (une seule fois)

1. Installez ces programmes s'ils manquent. Dans PowerShell :
   ```powershell
   winget install OpenJS.NodeJS.LTS
   winget install Python.Python.3.12
   winget install Microsoft.DotNet.SDK.8
   ```
   Il faut aussi **SQL Server LocalDB**. Il vient avec Visual Studio (charge de travail « Développement web et ASP.NET »).
2. Extrayez le zip dans un dossier court, par exemple `C:\Qanoun-AI`.
3. Double-cliquez sur **`1-installer.bat`**. S'il manque un programme, il vous dit lequel.

Le script crée aussi les clés secrètes (JWT et service d'IA). Elles restent sur votre ordinateur et ne sont dans aucun fichier du projet partagé.

## 2. Lancer

Double-cliquez sur **`2-lancer.bat`**. Trois fenêtres noires s'ouvrent, puis le site. Pour arrêter, fermez les trois fenêtres.
La base de données et ses tables sont créées au premier lancement.

**Mettre à jour une installation existante :** fermez les trois fenêtres, extrayez le nouveau zip par-dessus l'ancien dossier (« Remplacer les fichiers »), puis relancez `1-installer.bat` et `2-lancer.bat`. Vos comptes, vos clés et vos réglages sont conservés. Tout le monde doit se reconnecter une fois.

## 3. Vérifier

Site lancé, double-cliquez sur **`3-verifier.bat`**. Il teste les comptes, le forum, la photo de profil, le mot de passe oublié, le chat en français et en arabe, une question qui suit la précédente et les avis sur les réponses (34 vérifications, 35 si un modèle rédige les réponses), puis écrit `rapport-verification.txt`.
Il crée deux comptes de test et une question de forum dans votre base locale, puis les supprime. Attendez une minute avant de le relancer : les essais de connexion sont limités.

Ensuite, regardez vous-même dans le navigateur :
- [ ] administrateur : le tableau de bord s'affiche avec les bons nombres
- [ ] citoyen puis avocat : *Mon profil*, choisir une photo, la cadrer, l'enregistrer ; celle de l'avocat apparaît à côté de ses réponses au forum
- [ ] signaler une question avec un compte citoyen, puis la masquer et la rétablir avec le compte administrateur
- [ ] suspendre un compte de test : il ne peut plus se connecter ; le réactiver
- [ ] étoile sur un article, puis *Mon espace*, *Articles favoris* : l'article y est
- [ ] Code de commerce en français : aucun titre en arabe ; bouton العربية : tout passe en arabe
- [ ] Code pénal, filtre « vol » : l'article 258 est dans la liste
- [ ] bouton lune : tout reste lisible en mode sombre
- [ ] chat : une question en français, une en arabe, puis un clic sur une source ; comparez la réponse avec le texte de l'article
- [ ] chat : une question qui suit la première, par exemple « À quel âge peut-on se marier ? », puis « Et avec l'accord du juge ? »
- [ ] chat : cliquez sur 👎, puis ouvrez *Avis sur le chat* avec le compte administrateur : la question et la réponse y sont
- [ ] chat, compte citoyen : *Demander à un avocat* ouvre le forum avec la question déjà écrite

## 4. Les tableaux de bord

| Page | Pour qui | Contenu |
|---|---|---|
| `/admin` | administrateur | ce qui attend une décision, chiffres et courbes sur 7 jours, 30 jours ou 12 mois, dernières questions, export CSV |
| `/admin/moderation` | administrateur | messages signalés : masquer, garder, rétablir ou supprimer |
| `/admin/utilisateurs` | administrateur | chercher un compte, le suspendre, le réactiver, retirer sa photo |
| `/admin/lettre` | administrateur | abonnés, export Excel (CSV), écrire et envoyer une lettre |
| `/admin/avis` | administrateur | réponses du chat jugées utiles ou non, avec la question ; le nom de la personne n'est pas affiché |
| `/espace` | citoyen | chiffres, réponses reçues, dernières questions |
| `/espace` | avocat | questions à traiter, activité, fin de sa vérification |
| `/espace/questions` | citoyen, avocat | toutes ses questions ; pour l'avocat, choix des domaines et questions sans réponse |
| `/espace/reponses` | avocat | ses réponses au forum |
| `/espace/favoris` | citoyen, avocat | articles de loi enregistrés |
| `/profil` | tous | photo, nom, e-mails reçus, mot de passe, suppression du compte |
| `/confidentialite` | tout le monde, même sans compte | données enregistrées, durées, droits, mentions légales |

Ces pages sont dans le menu de gauche (bouton ☰ sur téléphone). Depuis le reste du site, on y entre par le menu du compte, en haut à droite. Les pastilles en haut indiquent ce qui attend la personne.

**Photo de profil.** *Mon profil*, puis *Choisir une photo* (JPEG, PNG ou WebP). Le site la recadre en carré de 320 pixels et enlève ses informations cachées, par exemple le lieu de prise de vue.

| Photo | Qui la voit |
|---|---|
| citoyen | lui et l'administrateur ; jamais au forum |
| avocat | tout le monde, à côté de ses réponses |

**Modèle graphique.** La mise en page vient du modèle Sedap (ThemeWagon, licence MIT). Gardez le fichier `frontend/licences/sedap-MIT.txt` : la licence le demande. Couleurs : `frontend/src/styles/board.css`.

**Masquer ou supprimer ?** Un message masqué disparaît du forum et peut revenir ; son auteur lit le motif dans son espace. Un message supprimé est perdu.

**Protection des comptes.** Cinq mauvais mots de passe de suite bloquent le compte 15 minutes. Changer son mot de passe ferme les sessions ouvertes sur les autres appareils. Une suspension agit tout de suite.

**Suppression d'un compte.** La personne choisit de supprimer aussi ses messages du forum, ou de les laisser sous le nom « Compte supprimé ». Un compte administrateur ne se supprime pas depuis le site.

## 5. Vérifier les avocats

Un avocat inscrit est « en attente » : il ne peut pas répondre au forum tant que vous ne l'avez pas vérifié.

**Créer votre compte administrateur (une seule fois) :** double-cliquez sur **`4-administrateur.bat`**, puis choisissez une adresse et un mot de passe. Aucune page du site ne donne ce rôle. Relancé avec la même adresse, le script change le mot de passe.

**Pour chaque demande**, connectez-vous avec ce compte. Le tableau de bord s'ouvre ; allez dans *Avocats*.

1. Ouvrez l'annuaire de l'Ordre et comparez le nom, la section et le gouvernorat.
2. Cliquez sur *Créer un code*. Si l'Ordre publie un e-mail, écrivez-le : la plateforme envoie le code (si un service d'e-mail est branché, voir la partie 6 ; sinon la page vous demande de copier le message et de l'envoyer vous-même). Sans e-mail publié, laissez vide et transmettez le message au téléphone **publié par l'Ordre**. N'utilisez jamais l'adresse du compte.
3. L'avocat saisit le code dans *Ma vérification*. Son compte est vérifié et ses réponses portent le badge.

Sans contact publié, utilisez *Approuver sans code* et notez votre preuve, par exemple une inscription confirmée par téléphone par l'Ordre. Si la personne est introuvable, refusez avec un motif : elle peut corriger ses informations.

| Règle | Valeur |
|---|---|
| Durée d'une vérification | 12 mois, puis les réponses sont bloquées |
| Rappel dans l'onglet *À renouveler* | 30 jours avant la fin |
| Code | 8 chiffres, 7 jours, 5 essais |

Ces durées sont dans `backend/9anoun_backend/Services/LawyerVerification.cs`. Les avocats inscrits avant cette version repassent « en attente ».

**À essayer une fois vous-même**, car `3-verifier.bat` ne connaît pas votre mot de passe :
- [ ] inscrire un faux avocat, lui créer un code, le saisir, puis répondre à une question
- [ ] retirer sa vérification : le badge disparaît et il ne peut plus répondre

## 6. Les e-mails

La plateforme écrit un e-mail dans cinq cas : mot de passe oublié, mot de passe changé, code d'un avocat, réponse reçue au forum, lettre d'information.

**Sans service d'envoi**, rien ne part : chaque message devient un fichier dans `backend\9anoun_backend\e-mails-de-test`. Pour essayer « Mot de passe oublié ? », ouvrez le dernier fichier et copiez le lien dans le navigateur.

**Pour envoyer de vrais messages**, choisissez un service, puis double-cliquez sur **`5-emails.bat`**.

*Gmail (le plus simple pour une démonstration, environ 500 messages par jour) :*
1. Activez la validation en deux étapes : https://myaccount.google.com/security
2. Créez un mot de passe d'application : https://myaccount.google.com/apppasswords
3. Lancez `5-emails.bat`, choisissez 1, puis donnez votre adresse et ces 16 lettres.

*Brevo (300 messages par jour gratuits, vous pouvez utiliser une autre adresse d'expéditeur) :*
1. Créez un compte sur https://www.brevo.com et validez votre adresse d'expéditeur dans *Senders*.
2. Ouvrez *SMTP & API* et créez une **clé SMTP** (pas une clé API).
3. Lancez `5-emails.bat`, choisissez 2, puis donnez l'identifiant SMTP, la clé et l'adresse.

Le script envoie un message d'essai. S'il échoue, il affiche la raison et ne garde aucun réglage. Fermez ensuite les trois fenêtres noires et relancez `2-lancer.bat`.

Votre mot de passe est rangé dans les secrets de votre session Windows, dans aucun fichier du projet. Ne l'envoyez à personne. Pour revenir au mode test, relancez le script et choisissez 3.

**Ce réglage est propre à chaque ordinateur.** Il n'est pas dans le zip : chaque personne qui installe la plateforme doit lancer `5-emails.bat` sur le sien, avec sa propre adresse.

**Lettre d'information :** une personne n'est abonnée qu'après avoir cliqué sur le lien de confirmation. Les abonnés inscrits avant cette version doivent s'inscrire de nouveau.

## 7. Avoir de vraies réponses dans le chat

Sans modèle de langue, le chat montre seulement les articles les plus proches. Avec un modèle, il lit ces articles, répond à la question avec des phrases simples et cite seulement les articles utiles.

Double-cliquez sur **`6-reponses.bat`** et choisissez :

| Choix | Avantages | Inconvénients |
|---|---|---|
| **1. Gemini** (Google) | rapide, rien à installer, gratuit dans la limite d'un quota | Internet obligatoire ; Google peut lire les questions de l'offre gratuite |
| **2. Ollama** (sur cet ordinateur) | rien n'est envoyé, aucun quota | 3,4 Go à télécharger, 8 Go de mémoire, plus lent sans carte graphique |
| **3. Aucun** | rien à régler | le chat montre seulement les articles |

**Gemini**
1. Ouvrez https://aistudio.google.com/apikey (compte Google d'une personne majeure) et créez une clé.
2. Lancez `6-reponses.bat`, tapez 1, collez la clé avec un clic droit, puis Entrée. Rien ne s'affiche pendant la saisie.
3. Le script pose une question d'essai et montre la réponse. En cas d'erreur, il remet le réglage précédent.
4. Fermez les trois fenêtres noires et relancez `2-lancer.bat`.

**Ollama**
1. Dans PowerShell : `winget install Ollama.Ollama`, puis fermez la fenêtre.
2. Lancez `6-reponses.bat` et tapez 2. Le modèle est téléchargé, puis essayé.
3. Fermez les trois fenêtres noires et relancez `2-lancer.bat`.

**Comment le site évite les réponses inventées :** une réponse qui ne cite aucun article, ou qui en cite un absent des textes trouvés, n'est pas montrée ; le chat affiche alors les articles. Ce contrôle ne garantit pas que le modèle a bien compris l'article : le site demande donc de vérifier.

**Données personnelles :** avant un envoi à Google, les adresses e-mail et les numéros à huit chiffres sont masqués. Les noms ne le sont pas ; le site demande de ne pas en écrire. Avant une ouverture au public, préférez Ollama ou l'offre payante de Google.

La clé est dans `ia\.env`, sur votre ordinateur seulement. Ne l'envoyez à personne. Chaque membre du groupe crée la sienne.

**Une conversation suivie :** le chat envoie aussi vos deux derniers échanges. « Et si j'ai 17 ans ? » est donc compris après une question sur le mariage. Pour changer de sujet, cliquez sur *Nouvelle discussion*.

**👍 et 👎 :** l'avis est enregistré avec la question et la réponse. Lisez les 👎 dans *Avis sur le chat* : ils montrent ce qui est à corriger. Un second clic retire l'avis.

**Demander à un avocat :** ce bouton prépare une question pour le forum. Rien n'est publié avant que la personne relise et clique sur *Publier la question*.

## 8. Supprimer les anciennes clés

Les clés de l'ancien zip `9anounGPT-complet.zip` ont circulé. Elles ne servent plus : supprimez-les sur chaque site et ne partagez plus ce zip.

- [ ] Pinecone : app.pinecone.io, puis *API Keys*
- [ ] Google : aistudio.google.com, puis *API keys*
- [ ] Clerk : dashboard.clerk.com, puis *API Keys*

L'ancienne clé JWT d'Amine est déjà remplacée. Elle reste dans l'historique de son dépôt Git, mais elle n'ouvre plus rien ici.

## 9. Les textes de loi

4 333 articles, 8 codes, en français et en arabe. Chaque fiche affiche la date de son édition.

| Code | Français | Arabe |
|---|---|---|
| Obligations et contrats | 1 398 (éd. 2023) | 1 393 (éd. 2010) |
| Statut personnel | 218 (éd. 2024) | 218 (éd. 2017) |
| Travail | 477 (éd. 2023) | 475 (éd. 2018) |
| Commerce | 583 (éd. 2024) | 578 (éd. 2019) |
| Procédure civile et commerciale | 461 (éd. 2017) | 461 (éd. 2017) |
| Procédure pénale | 369 (éd. 2023) | 364 (éd. 2017) |
| Pénal | 314 (éd. 2012) | 337 (éd. 2019) |
| Sociétés commerciales | 490 (éd. 2022) | 467 (éd. 2018) |

**Les deux langues n'ont pas le même âge.** Quand une langue cite une loi plus récente que l'édition de l'autre, l'ancien texte est masqué et la fiche l'explique : 23 articles du Code pénal en français, 39 textes arabes. Une modification que l'éditeur n'a pas signalée en note n'est pas détectée.

**37 articles sont dépassés par des lois récentes.** Le site et le chat les signalent, avec un lien vers la loi : contrats de travail (loi 2025-9), chèques (loi 2024-41), Code pénal, articles 96 et 98 (loi 2025-14). La liste est dans `ia/data/raw/modifications.json`. Elle n'est pas garantie complète.

**11 articles sont incomplets en français** (COC 338, 439, 1156 et 1330, CPP 163 et 350 bis, CCOM 727 et 728, CPCC 29, 238 et 358). Une note renvoie au texte arabe.

### Ajouter un code ou une édition plus récente

Téléchargez le PDF officiel (texte sélectionnable, pas un scan), puis dans le dossier du projet :

```powershell
ia\.venv\Scripts\pip install -r outils\requirements.txt
ia\.venv\Scripts\python outils\importer_code.py COC fr COC.pdf --edition 2023-04-04 --essai
```

Vérifiez le résultat, relancez sans `--essai`, puis relancez `1-installer.bat` et `2-lancer.bat`.

Remplacez la date par celle écrite dans le PDF. Si le PDF ne donne qu'une année, ajoutez par exemple `--libelle 2012`.

| À améliorer | Où le trouver |
|---|---|
| Obligations et contrats, français : 4 articles incomplets | [ministère de la Justice (PDF)](https://www.justice.gov.tn/fileadmin/medias/references_juridiques/codes_juridiques/COC.pdf) |
| Pénal, français : édition plus récente que 2012 | Imprimerie officielle (IORT) |
| Obligations et contrats, arabe : édition plus récente que 2010 | Imprimerie officielle (IORT) |

## 10. Faire valider par un juriste

Envoyez `juriste/validation-juriste.xlsx` : 171 questions de la FAQ, le glossaire arabe-français et 14 points juridiques. Quand il revient rempli, remettez-le au même endroit, puis :

```powershell
ia\.venv\Scripts\python outils\importer_validation.py
```

Demandez aussi à l'IORT si les textes peuvent être publiés en ligne (« Tous droits réservés »).

## 11. En cas de panne

| Message | Solution |
|---|---|
| « Windows a protégé votre ordinateur » | Cliquez sur « Informations complémentaires », puis « Exécuter quand même ». |
| `npm` ou `python` n'est pas reconnu | Fermez toutes les fenêtres après l'installation, puis recommencez. |
| « Jwt:Key est absente » | Relancez `1-installer.bat`. |
| « A network-related error… SQL Server » | Dans un terminal : `sqllocaldb start MSSQLLocalDB`. |
| Le chat dit « service injoignable » | La fenêtre « Service d'IA » est fermée ou en erreur. Relancez `2-lancer.bat`. |
| « Le port est déjà utilisé » | Fermez les anciennes fenêtres noires. |
| Le chat répond avec une clé refusée (502) | Relancez `1-installer.bat` : il remet la même clé des deux côtés. |
| 1-installer.bat : « file is being used by another process » | Fermez les trois fenêtres de la plateforme, puis relancez. |
| « Trop d'erreurs : ce compte est bloqué » | Attendez 15 minutes, ou utilisez « Mot de passe oublié ? ». |
| Le chat montre seulement des articles | Aucun modèle n'est réglé, ou il n'a pas répondu : la raison est dans la fenêtre « Service d'IA ». Relancez `6-reponses.bat`. |
| Un e-mail n'arrive pas | Regardez dans les indésirables, puis dans la fenêtre « API » : la raison y est écrite. Relancez `5-emails.bat`. |
| Mot de passe administrateur oublié ou compte bloqué | Relancez `4-administrateur.bat` avec la même adresse. |
| Le site reste en ancienne version | Ctrl + F5 dans le navigateur. |

## 12. Limites à connaître

- La vérification d'un avocat repose sur votre contrôle dans l'annuaire de l'Ordre. Je n'ai pas vu de numéro d'inscription dans cet annuaire : la vérification prouve donc la personne, pas le numéro saisi.
- Recette réussie sous Windows avec SQL Server LocalDB le 25/12/2026 (32 vérifications). Les nouveautés du 28/12 (conversation suivie, avis sur les réponses) sont essayées avec une API de test seulement : relancez `3-verifier.bat`. **Masquer un message, suspendre un compte et envoyer une lettre n'ont pas encore été essayés avec l'API réelle.**
- L'adresse e-mail d'un compte n'est pas contrôlée à l'inscription. Seule la lettre d'information demande une confirmation.
- La file des e-mails est en mémoire : un message pas encore envoyé est perdu si l'API s'arrête.
- **Avant d'ouvrir le site au public :** écrivez une adresse de contact dans `frontend/src/data/contact.js` (elle s'affiche dans la page Confidentialité), faites relire cette page par un juriste et faites les démarches auprès de l'INPDP. Une question envoyée à Gemini sort de Tunisie : cela demande une autorisation, Ollama l'évite.
- L'historique du chat reste dans le navigateur. Seules les réponses notées 👍 ou 👎 sont enregistrées dans la base, jusqu'à la suppression du compte ou de l'avis.
- Mesures avec la recherche par mots-clés : le bon article est parmi les 4 cités pour 66 % des 170 questions en français et 85 % des 48 en arabe. Les réglages ont été choisis sur ces mêmes questions : attendez-vous à un peu moins en réalité.
