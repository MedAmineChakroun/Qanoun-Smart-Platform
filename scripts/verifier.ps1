# Vérifie toute la plateforme et écrit rapport-verification.txt. Lancez 2-lancer.bat d'abord.
# Crée deux comptes de test (verif-…@example.com) et une question de forum dans votre base locale, puis les supprime.
param([switch]$SansTests)
. (Join-Path $PSScriptRoot 'commun.ps1')

$resultats = New-Object Collections.Generic.List[object]
function Verifier($nom, [scriptblock]$essai) {
    try { $detail = & $essai; $bon = $true } catch { $detail = $_.Exception.Message; $bon = $false }
    $detail = (("$detail" -replace '\s+', ' ').Trim())
    if ($detail.Length -gt 160) { $detail = $detail.Substring(0, 160) + '…' }
    $resultats.Add([pscustomobject]@{ Bon = $bon; Nom = $nom; Detail = $detail })
    if ($bon) { Ok "$nom  $detail" } else { Write-Host "  ERREUR  $nom  $detail" -ForegroundColor Red }
}
function Exiger($condition, $message) { if (-not $condition) { throw $message } }

# Appel HTTP en UTF-8, avec le code de réponse (Invoke-RestMethod de PowerShell 5.1 abîme l'arabe).
function Appeler($methode, $url, $corps = $null, $entetes = @{}, $delai = 300) {
    $client = New-Object Net.Http.HttpClient
    $client.Timeout = [TimeSpan]::FromSeconds($delai)
    try {
        $requete = New-Object Net.Http.HttpRequestMessage ([Net.Http.HttpMethod]::new($methode), $url)
        foreach ($k in $entetes.Keys) { [void]$requete.Headers.TryAddWithoutValidation($k, $entetes[$k]) }
        if ($corps -is [byte[]]) {   # une photo, envoyée telle quelle
            $requete.Content = New-Object Net.Http.ByteArrayContent (, $corps)
            $requete.Content.Headers.ContentType = [Net.Http.Headers.MediaTypeHeaderValue]::Parse('image/jpeg')
        }
        elseif ($null -ne $corps) { $requete.Content = New-Object Net.Http.StringContent (($corps | ConvertTo-Json -Compress -Depth 5), [Text.Encoding]::UTF8, 'application/json') }
        $reponse = $client.SendAsync($requete).GetAwaiter().GetResult()
        $texte = [Text.Encoding]::UTF8.GetString($reponse.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult())
        $json = $null
        if ($texte) { try { $json = $texte | ConvertFrom-Json } catch { } }
        return [pscustomobject]@{ Code = [int]$reponse.StatusCode; Json = $json; Texte = $texte }
    }
    finally { $client.Dispose() }
}
Add-Type -AssemblyName System.Net.Http
$ApiUrl = 'http://localhost:5290/api'

if (-not $SansTests) {
    Titre 'Tests automatiques'
    Verifier 'tests du site' { Lancer 'npm test' $Npm @('test', '--silent') $Front -Silencieux; 'réussis' }
    Verifier 'compilation du site' { Lancer 'npm run build' $Npm @('run', 'build', '--silent') $Front -Silencieux; 'réussie' }
    Verifier "tests du service d'IA" { Lancer 'unittest' $PythonIa @('-m', 'unittest', 'discover', '-s', 'tests') $Ia -Silencieux; 'réussis' }
}

Titre "Service d'IA"
Verifier 'service démarré' {
    $r = Appeler 'GET' 'http://127.0.0.1:8000/health'
    Exiger ($r.Code -eq 200 -and $r.Json.status -eq 'ok') "réponse inattendue : $($r.Texte)"
    $script:modele = $r.Json.modele
    "$($r.Json.passages) passages, recherche $($r.Json.recherche), réponses $($r.Json.reponse) $modele".Trim()
}
Verifier 'refus sans clé de service' {
    $r = Appeler 'POST' 'http://127.0.0.1:8000/ask' @{ question = 'Quel est le délai de préavis ?' }
    Exiger ($r.Code -eq 401) "401 attendu, reçu $($r.Code)"; '401'
}

Titre 'API et base de données'
$jeton = ''; $jetonAvocat = ''; $numero = Get-Date -Format 'yyyyMMddHHmmss'
$passe = 'Verif#' + (Nouvelle-Cle 6) + 'A1'; $passeCitoyen = $passe
Verifier 'inscription citoyen' {
    $r = Appeler 'POST' "$ApiUrl/auth/register" @{ fullName = 'Compte de test'; email = "verif-$numero@example.com"; password = $passe; role = 'Citoyen' }
    Exiger ($r.Code -eq 200 -and $r.Json.token) "code $($r.Code) : $($r.Texte)"; "verif-$numero@example.com"
}
Verifier 'connexion' {
    $r = Appeler 'POST' "$ApiUrl/auth/login" @{ email = "verif-$numero@example.com"; password = $passe }
    Exiger ($r.Code -eq 200 -and $r.Json.token) "code $($r.Code) : $($r.Texte)"; $script:jeton = $r.Json.token; 'jeton reçu'
}
Verifier 'mauvais mot de passe refusé' {
    $r = Appeler 'POST' "$ApiUrl/auth/login" @{ email = "verif-$numero@example.com"; password = 'faux' }
    Exiger ($r.Code -eq 401) "401 attendu, reçu $($r.Code)"; '401'
}
Verifier 'identité' {
    $r = Appeler 'GET' "$ApiUrl/auth/me" $null @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -eq 200) "code $($r.Code)"; $r.Json.email
}
Verifier 'inscription avocat' {
    $r = Appeler 'POST' "$ApiUrl/auth/register" @{ fullName = 'Avocat de test'; email = "verif-avocat-$numero@example.com"; password = $passe; role = 'Lawyer'; barNumber = "TEST-$numero"; section = 'appel'; governorate = 'tunis' }
    Exiger ($r.Code -eq 200 -and $r.Json.token) "code $($r.Code) : $($r.Texte)"; $script:jetonAvocat = $r.Json.token; "TEST-$numero"
}
Verifier 'avocat : compte en attente' {
    $r = Appeler 'GET' "$ApiUrl/lawyers/me" $null @{ Authorization = "Bearer $jetonAvocat" }
    Exiger ($r.Code -eq 200 -and $r.Json.status -eq 'pending') "« pending » attendu, reçu $($r.Code) : $($r.Texte)"; 'en attente'
}
Verifier 'avocat : aucun code accepté avant celui de l''administrateur' {
    $r = Appeler 'POST' "$ApiUrl/lawyers/me/code" @{ code = '12345678' } @{ Authorization = "Bearer $jetonAvocat" }
    Exiger ($r.Code -eq 400) "400 attendu, reçu $($r.Code)"; '400'
}
Verifier 'administration fermée aux autres comptes' {
    foreach ($page in 'dashboard', 'lawyers', 'moderation', 'users', 'newsletter') {
        $r = Appeler 'GET' "$ApiUrl/admin/$page" $null @{ Authorization = "Bearer $jetonAvocat" }
        Exiger ($r.Code -eq 403) "/admin/$page : 403 attendu avec un compte avocat, reçu $($r.Code)"
    }
    $r = Appeler 'GET' "$ApiUrl/admin/lawyers"
    Exiger ($r.Code -eq 401) "401 attendu sans connexion, reçu $($r.Code)"; '403 et 401'
}
$question = 0
Verifier 'forum : question' {
    $r = Appeler 'POST' "$ApiUrl/forum/questions" @{ title = 'Question de vérification automatique'; body = 'Cette question a été créée par le script de vérification.'; category = 'travail' } @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -in 200, 201) "code $($r.Code) : $($r.Texte)"; $script:question = $r.Json.id; "n° $($r.Json.id)"
}
Verifier 'forum : un avocat non vérifié ne peut pas répondre' {
    $r = Appeler 'POST' "$ApiUrl/forum/questions/$question/answers" @{ body = 'Cette réponse doit être refusée : avocat non vérifié.' } @{ Authorization = "Bearer $jetonAvocat" }
    Exiger ($r.Code -eq 403) "403 attendu, reçu $($r.Code) : $($r.Texte)"; '403'
}
Verifier "forum : un citoyen ne peut pas répondre" {
    $r = Appeler 'POST' "$ApiUrl/forum/questions/$question/answers" @{ body = 'Cette réponse doit être refusée par le serveur.' } @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -eq 403) "403 attendu, reçu $($r.Code)"; '403'
}

Titre 'Espaces personnels et signalements'
Verifier 'espace du citoyen' {
    $r = Appeler 'GET' "$ApiUrl/me/questions" $null @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -eq 200 -and @($r.Json)[0].id -eq $question) "question $question attendue, reçu $($r.Code) : $($r.Texte)"; 'ma question est listée'
}
Verifier 'espace de l''avocat, domaines' {
    $avocat = @{ Authorization = "Bearer $jetonAvocat" }
    $r = Appeler 'PUT' "$ApiUrl/lawyers/me/domains" @{ domains = @('travail', 'famille') } $avocat
    Exiger ($r.Code -lt 300) "code $($r.Code) : $($r.Texte)"
    $r = Appeler 'GET' "$ApiUrl/lawyers/me/dashboard" $null $avocat
    Exiger ($r.Code -eq 200 -and @($r.Json.domains).Count -eq 2) "code $($r.Code) : $($r.Texte)"
    Exiger (@($r.Json.unanswered | Where-Object { $_.id -eq $question }).Count -eq 1) 'la question sans réponse n''est pas proposée'; '2 domaines, question proposée'
}
Verifier 'articles favoris' {
    $moi = @{ Authorization = "Bearer $jeton" }
    $r = Appeler 'PUT' "$ApiUrl/me/favorites/CT-14-bis" $null $moi
    Exiger ($r.Code -lt 300) "code $($r.Code) : $($r.Texte)"
    $r = Appeler 'GET' "$ApiUrl/me/favorites" $null $moi
    Exiger ($r.Code -eq 200 -and @($r.Json) -contains 'CT-14-bis') "code $($r.Code) : $($r.Texte)"; 'CT-14-bis enregistré'
}
Verifier 'forum : signalement' {
    $r = Appeler 'POST' "$ApiUrl/forum/questions/$question/report" @{ reason = 'inconnue' } @{ Authorization = "Bearer $jetonAvocat" }
    Exiger ($r.Code -eq 400) "400 attendu pour une raison inconnue, reçu $($r.Code)"
    $r = Appeler 'POST' "$ApiUrl/forum/questions/$question/report" @{ reason = 'autre'; comment = 'Vérification automatique.' } @{ Authorization = "Bearer $jetonAvocat" }
    Exiger ($r.Code -lt 300) "code $($r.Code) : $($r.Texte)"; 'enregistré'
}
# Petite image JPEG verte de 16 x 16 pixels.
$jpeg = [Convert]::FromBase64String('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCMAU2//9k=')
$photo = ''
Verifier 'photo de profil' {
    $moi = @{ Authorization = "Bearer $jeton" }
    $r = Appeler 'PUT' "$ApiUrl/me/photo" ([Text.Encoding]::ASCII.GetBytes('ceci n''est pas une photo')) $moi
    Exiger ($r.Code -eq 400) "un faux fichier doit être refusé (400), reçu $($r.Code) : $($r.Texte)"
    $r = Appeler 'PUT' "$ApiUrl/me/photo" $jpeg $moi
    Exiger ($r.Code -eq 200 -and $r.Json.photoId) "code $($r.Code) : $($r.Texte)"; $ancienne = $r.Json.photoId
    $r = Appeler 'GET' "$ApiUrl/photos/$ancienne"
    Exiger ($r.Code -eq 200) "la photo ne s'affiche pas, reçu $($r.Code)"
    $r = Appeler 'PUT' "$ApiUrl/me/photo" $jpeg $moi
    Exiger ($r.Code -eq 200 -and $r.Json.photoId -ne $ancienne) "code $($r.Code) : $($r.Texte)"; $script:photo = $r.Json.photoId
    $r = Appeler 'GET' "$ApiUrl/photos/$ancienne"
    Exiger ($r.Code -eq 404) "l'ancienne photo doit être effacée, reçu $($r.Code)"
    $r = Appeler 'GET' "$ApiUrl/me" $null $moi
    Exiger ($r.Json.photoId -eq $photo) "la photo n'est pas dans le profil : $($r.Texte)"; 'enregistrée, remplacée, faux fichier refusé'
}
Verifier 'pastilles et réponses reçues' {
    $r = Appeler 'GET' "$ApiUrl/me/notifications" $null @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -eq 200 -and $r.Json.newAnswers -eq 0) "citoyen : code $($r.Code) : $($r.Texte)"
    $r = Appeler 'GET' "$ApiUrl/me/answers" $null @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -eq 200 -and $r.Texte -eq '[]') "réponses reçues : code $($r.Code) : $($r.Texte)"
    $r = Appeler 'GET' "$ApiUrl/me/notifications" $null @{ Authorization = "Bearer $jetonAvocat" }
    Exiger ($r.Code -eq 200 -and $r.Json.unanswered -ge 1 -and $r.Json.verification -eq 'pending') "avocat : code $($r.Code) : $($r.Texte)"; "avocat : $($r.Json.unanswered) question(s) à traiter"
}

Titre 'Assistant, de bout en bout (site -> API -> service d''IA)'
Verifier 'refus sans connexion' {
    $r = Appeler 'POST' "$ApiUrl/chat/ask" @{ question = 'Quel est le délai de préavis ?' }
    Exiger ($r.Code -eq 401) "401 attendu, reçu $($r.Code)"; '401'
}
$questions = @(
    @{ Nom = 'question en français'; Q = "À partir de quel âge peut-on se marier en Tunisie ?"; Code = 'CSP'; Article = '5' },
    @{ Nom = 'question en arabe'; Q = 'ما هو السن القانوني للزواج في تونس؟'; Code = 'CSP'; Article = '5' },
    @{ Nom = 'question hors sujet'; Q = 'Quelle est la recette du couscous au poisson ?'; Code = ''; Article = '' }
)
$redigees = 0
foreach ($q in $questions) {
    Verifier $q.Nom {
        $debut = Get-Date
        $r = Appeler 'POST' "$ApiUrl/chat/ask" @{ question = $q.Q; conversation_id = [guid]::NewGuid().ToString() } @{ Authorization = "Bearer $jeton" }
        Exiger ($r.Code -eq 200) "code $($r.Code) : $($r.Texte)"
        $sources = @($r.Json.sources | Where-Object { $_ })
        $cites = ($sources | ForEach-Object { "$($_.code) $($_.article)" }) -join ', '
        if ($q.Code) { Exiger ($cites -match "\b$($q.Code) $($q.Article)\b") "article $($q.Code) $($q.Article) attendu, reçu : $cites" }
        else { Exiger ($sources.Count -eq 0) "aucune source attendue, reçu : $cites"; $cites = 'refusée, aucune source' }
        if ($r.Json.mode -eq 'redige') { $script:redigees++ }
        "$cites ($([math]::Round(((Get-Date) - $debut).TotalSeconds, 1)) s)"
    }
}
Verifier 'question qui suit la précédente' {
    $avant = @(@{ question = 'À quel âge peut-on se marier en Tunisie ?'; answer = 'Dix-huit ans révolus [Code du statut personnel, art. 5].' })
    $r = Appeler 'POST' "$ApiUrl/chat/ask" @{ question = 'Et avec l''accord du juge ?'; conversation_id = [guid]::NewGuid().ToString(); history = $avant } @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -eq 200) "code $($r.Code) : $($r.Texte)"
    $cites = (@($r.Json.sources | Where-Object { $_ }) | ForEach-Object { "$($_.code) $($_.article)" }) -join ', '
    Exiger ($cites -match '\bCSP \d') "un article du Code du statut personnel est attendu, reçu : $cites"; $cites
}
Verifier 'avis sur une réponse' {
    $moi = @{ Authorization = "Bearer $jeton" }; $id = [guid]::NewGuid().ToString()
    foreach ($utile in $false, $true) {   # le second envoi change l'avis, sans en ajouter un autre
        $r = Appeler 'POST' "$ApiUrl/chat/feedback" @{ id = $id; helpful = $utile; question = 'Question de test ?'; answer = 'Réponse de test.' } $moi
        Exiger ($r.Code -eq 204) "code $($r.Code) : $($r.Texte)"
    }
    $r = Appeler 'POST' "$ApiUrl/chat/feedback" @{ id = $id; helpful = $true; question = 'Question de test ?'; answer = 'x' } @{ Authorization = "Bearer $jetonAvocat" }
    Exiger ($r.Code -eq 404) "l'avis d'une autre personne doit être protégé (404), reçu $($r.Code)"
    $r = Appeler 'GET' "$ApiUrl/admin/feedback" $null $moi
    Exiger ($r.Code -eq 403) "la liste des avis doit être réservée à l'administrateur (403), reçu $($r.Code)"
    $r = Appeler 'DELETE' "$ApiUrl/chat/feedback/$id" $null $moi
    Exiger ($r.Code -eq 204) "code $($r.Code) : $($r.Texte)"; 'enregistré, changé, retiré'
}
if ($modele) {
    Verifier "réponses rédigées ($modele)" {
        Exiger ($redigees -eq 2) "$redigees réponse(s) rédigée(s) sur 2 : la raison est dans la fenêtre « Service d'IA ». Relancez 6-reponses.bat."; '2 sur 2'
    }
}

Titre 'Sécurité des comptes et e-mails'
function Connexion($adresse, $motDePasse) { Appeler 'POST' "$ApiUrl/auth/login" @{ email = $adresse; password = $motDePasse } }
# Dernier message de test envoyé à cette adresse. La file d'envoi est vidée en arrière-plan : on attend un peu.
function Lire-EmailDeTest($adresse, $motif) {
    foreach ($i in 1..20) {
        $fichiers = @(Get-ChildItem (Join-Path (Join-Path $Api 'e-mails-de-test') '*.txt') -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 10)
        foreach ($f in $fichiers) {
            $texte = [IO.File]::ReadAllText($f.FullName)
            if ($texte.Contains($adresse) -and $texte -match $motif) { return [uri]::UnescapeDataString($Matches[1]) }
        }
        Start-Sleep -Milliseconds 500
    }
    throw "aucun message pour $adresse dans e-mails-de-test"
}
$adresse = "verif-$numero@example.com"; $adresseAvocat = "verif-avocat-$numero@example.com"
Verifier 'compte bloqué après 5 erreurs' {
    foreach ($i in 1..5) { $r = Connexion $adresseAvocat "faux-$i" }
    Exiger ($r.Code -eq 401 -and $r.Texte -match 'temporarily locked') "blocage attendu, reçu $($r.Code) : $($r.Texte)"
    $r = Connexion $adresseAvocat $passe
    Exiger ($r.Code -eq 401) "le bon mot de passe doit être refusé pendant 15 minutes, reçu $($r.Code)"; '15 minutes'
}
# Avec un vrai service, ces essais enverraient des messages à des adresses qui n'existent pas.
if ((Lire 'dotnet' @('user-secrets', 'list', '--project', $Api)) -match '(?m)^Email:Password = \S') {
    Info 'un service d''e-mail est branché : mot de passe oublié et lettre ne sont pas essayés ici'
}
else {
    Verifier 'mot de passe oublié' {
        $r = Appeler 'POST' "$ApiUrl/auth/forgot-password" @{ email = "inconnu-$numero@example.com" }
        Exiger ($r.Code -eq 200) "200 attendu pour une adresse inconnue, reçu $($r.Code)"
        $r = Appeler 'POST' "$ApiUrl/auth/forgot-password" @{ email = $adresse }
        Exiger ($r.Code -eq 200) "code $($r.Code) : $($r.Texte)"
        $lien = Lire-EmailDeTest $adresse 'token=([^\s&]+)'
        $nouveau = 'Neuf#' + (Nouvelle-Cle 6) + 'A1'
        $r = Appeler 'POST' "$ApiUrl/auth/reset-password" @{ email = $adresse; token = $lien; password = $nouveau }
        Exiger ($r.Code -eq 204) "code $($r.Code) : $($r.Texte)"
        $r = Appeler 'GET' "$ApiUrl/auth/me" $null @{ Authorization = "Bearer $jeton" }
        Exiger ($r.Code -eq 401) "l'ancienne session doit être fermée, reçu $($r.Code)"
        $r = Connexion $adresse $nouveau
        Exiger ($r.Code -eq 200) "code $($r.Code) : $($r.Texte)"
        $script:jeton = $r.Json.token; $script:passeCitoyen = $nouveau; 'lien reçu, mot de passe changé, ancienne session fermée'
    }
    Verifier 'lettre d''information' {
        $r = Appeler 'POST' "$ApiUrl/newsletter/subscribe" @{ email = "lettre-$numero@example.com" }
        Exiger ($r.Code -eq 200 -and -not $r.Json.alreadySubscribed) "code $($r.Code) : $($r.Texte)"
        $lien = Lire-EmailDeTest "lettre-$numero@example.com" 'confirmer=([0-9a-f]+)'
        $r = Appeler 'POST' "$ApiUrl/newsletter/confirm" @{ token = $lien }
        Exiger ($r.Code -eq 200) "code $($r.Code) : $($r.Texte)"
        $r = Appeler 'POST' "$ApiUrl/newsletter/unsubscribe" @{ token = $lien }
        Exiger ($r.Code -eq 204) "code $($r.Code) : $($r.Texte)"; 'inscription, confirmation, désabonnement'
    }
}
Verifier 'suppression des comptes de test' {
    $r = Appeler 'POST' "$ApiUrl/me/delete" @{ password = 'faux'; deletePosts = $true } @{ Authorization = "Bearer $jeton" }
    Exiger ($r.Code -eq 400) "400 attendu avec un mauvais mot de passe, reçu $($r.Code)"
    foreach ($compte in @(@($jeton, $passeCitoyen), @($jetonAvocat, $passe))) {
        $r = Appeler 'POST' "$ApiUrl/me/delete" @{ password = $compte[1]; deletePosts = $true } @{ Authorization = "Bearer $($compte[0])" }
        Exiger ($r.Code -eq 204) "code $($r.Code) : $($r.Texte)"
    }
    $r = Connexion $adresse $passeCitoyen
    Exiger ($r.Code -eq 401) "connexion encore possible, reçu $($r.Code)"
    $r = Appeler 'GET' "$ApiUrl/forum/questions/$question"
    Exiger ($r.Code -eq 404) "la question existe encore, reçu $($r.Code)"
    if ($photo) {
        $r = Appeler 'GET' "$ApiUrl/photos/$photo"
        Exiger ($r.Code -eq 404) "la photo existe encore, reçu $($r.Code)"
    }
    'comptes, question et photo effacés'
}

Titre 'Site'
Verifier 'page du site' { $r = Appeler 'GET' 'http://localhost:5173/'; Exiger ($r.Code -eq 200) "code $($r.Code)"; 'http://localhost:5173' }
Verifier 'textes de loi' {
    $r = Appeler 'GET' 'http://localhost:5173/data/articles.json'
    $nombre = [regex]::Matches($r.Texte, '"article_num"').Count
    Exiger ($nombre -gt 4000) "seulement $nombre articles"; "$nombre articles"
}

$erreurs = @($resultats | Where-Object { -not $_.Bon }).Count
$lignes = @("Vérification de Qanoun-AI, $(Get-Date -Format 'dd/MM/yyyy HH:mm')", "$($resultats.Count - $erreurs) réussies, $erreurs en erreur", '') +
    @($resultats | ForEach-Object { '{0,-7} {1} : {2}' -f $(if ($_.Bon) { 'OK' } else { 'ERREUR' }), $_.Nom, $_.Detail })
$rapport = Join-Path $Racine 'rapport-verification.txt'
[IO.File]::WriteAllText($rapport, ($lignes -join "`r`n"), (New-Object Text.UTF8Encoding $true))
Write-Host ''
if ($erreurs) { Write-Host "$erreurs vérification(s) en erreur. Détail : rapport-verification.txt" -ForegroundColor Red; exit 1 }
Write-Host "Tout fonctionne ($($resultats.Count) vérifications). Rapport : rapport-verification.txt" -ForegroundColor Green
