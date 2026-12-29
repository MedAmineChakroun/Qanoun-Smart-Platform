# Branche un service d'envoi d'e-mails (Gmail ou Brevo), puis envoie un message d'essai.
# Le mot de passe est rangé dans les secrets de votre session Windows, comme la clé du JWT : il n'est dans aucun fichier du projet.
. (Join-Path $PSScriptRoot 'commun.ps1')
$OutputEncoding = New-Object Text.UTF8Encoding $false

function Demander($question) {
    while ($true) {
        $reponse = "$(Read-Host $question)".Trim()
        if ($reponse) { return $reponse }
    }
}
function Demander-Adresse($question) {
    while ($true) {
        $adresse = Demander $question
        if ($adresse -match '^[^@\s]+@[^@\s]+\.[^@\s]+$') { return $adresse }
        Attention 'Cette adresse n''est pas valide.'
    }
}
function Demander-Secret($question) {
    $secret = Read-Host $question -AsSecureString
    return (New-Object Net.NetworkCredential('', $secret)).Password
}
function Retirer-Reglages {
    foreach ($nom in 'Host', 'Port', 'User', 'Password', 'From') { [void](Lire 'dotnet' @('user-secrets', 'remove', "Email:$nom", '--project', $Api)) }
}

try {
    Titre 'Service d''envoi d''e-mails'
    if (-not (Test-Path (Join-Path $Api 'bin'))) { throw 'Lancez d''abord 1-installer.bat.' }
    Write-Host '  1. Gmail : un compte Gmail et un « mot de passe d''application » de 16 lettres'
    Write-Host '  2. Brevo : un compte gratuit sur brevo.com et sa « clé SMTP »'
    Write-Host '  3. Aucun : revenir au mode test (messages enregistrés dans un dossier)'
    $choix = ''
    while ($choix -notin '1', '2', '3') { $choix = Demander 'Votre choix (1, 2 ou 3)' }

    if ($choix -eq '3') {
        Retirer-Reglages
        Ok 'mode test : les messages iront dans backend\9anoun_backend\e-mails-de-test'
    }
    else {
        if ($choix -eq '1') {
            $serveur = 'smtp.gmail.com'
            $expediteur = Demander-Adresse 'Votre adresse Gmail'
            $utilisateur = $expediteur
            # Google affiche ce mot de passe en quatre groupes : les espaces n'en font pas partie.
            $secret = (Demander-Secret 'Mot de passe d''application (rien ne s''affiche pendant la saisie)') -replace '\s', ''
            if ($secret.Length -ne 16) { throw "un mot de passe d'application a 16 lettres (reçu : $($secret.Length)). Ce n'est pas le mot de passe de votre compte Gmail." }
        }
        else {
            $serveur = 'smtp-relay.brevo.com'
            $utilisateur = Demander 'Identifiant SMTP affiché par Brevo'
            $secret = (Demander-Secret 'Clé SMTP (rien ne s''affiche pendant la saisie)').Trim()
            if (-not $secret) { throw 'la clé SMTP est vide.' }
            $expediteur = Demander-Adresse 'Adresse d''expéditeur validée chez Brevo'
        }
        $essai = Demander-Adresse 'Adresse qui reçoit le message d''essai'

        # Passés par l'entrée du programme, et non sur sa ligne de commande : un autre programme ne peut pas les y lire.
        $reglages = [ordered]@{ 'Email:Host' = $serveur; 'Email:Port' = '587'; 'Email:User' = $utilisateur; 'Email:Password' = $secret; 'Email:From' = $expediteur }
        $ErrorActionPreference = 'Continue'
        ($reglages | ConvertTo-Json -Compress) | & dotnet user-secrets set --project $Api | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'les réglages n''ont pas été enregistrés.' }

        Info 'envoi du message d''essai…'
        & dotnet run --no-build --project $Api --launch-profile http -- tester-email $essai
        if ($LASTEXITCODE -ne 0) {
            Retirer-Reglages
            throw 'le message n''est pas parti (raison juste au-dessus). Les réglages ont été retirés : la plateforme reste en mode test.'
        }
        Ok 'réglages enregistrés'
    }
    Write-Host ''
    Write-Host 'Pour les appliquer, fermez les trois fenêtres noires, puis relancez 2-lancer.bat.' -ForegroundColor Green
}
catch {
    Write-Host ''
    Write-Host "ARRÊT : $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
