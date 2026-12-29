# Choisit le modèle qui rédige les réponses du chat (Gemini ou Ollama), puis l'essaie avec une vraie question.
# Les réglages vont dans ia/.env, sur cet ordinateur seulement : ce fichier n'est ni dans le zip, ni dans Git.
. (Join-Path $PSScriptRoot 'commun.ps1')
$ModeleOllama = 'qwen3.5:4b'

function Essayer {
    Info 'essai avec une question (« À partir de quel âge peut-on se marier en Tunisie ? »)…'
    $avant = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    Push-Location $Ia
    try { & $PythonIa 'scripts/essayer_reponse.py' | Out-Host; return $LASTEXITCODE -eq 0 }
    finally { Pop-Location; $ErrorActionPreference = $avant }
}

try {
    Titre 'Réponses rédigées du chat'
    if (-not (Test-Path $PythonIa)) { throw 'Lancez d''abord 1-installer.bat.' }
    if (-not (Test-Path (Join-Path $Ia 'data/index/documents.pkl'))) { throw 'L''index des articles est absent : relancez 1-installer.bat.' }
    $actuel = Lire-ReglageIa 'LLM_FOURNISSEUR'
    Write-Host "  Réglage actuel : $(if ($actuel) { $actuel } else { 'aucun (le chat montre seulement les articles)' })"
    Write-Host ''
    Write-Host '  1. Gemini : service de Google, gratuit avec une clé. Rapide. Les questions sont envoyées à Google.'
    Write-Host '  2. Ollama : modèle installé sur cet ordinateur (3,4 Go). Rien n''est envoyé. Plus lent.'
    Write-Host '  3. Aucun  : le chat montre seulement les articles de loi.'
    $choix = ''
    while ($choix -notin '1', '2', '3') { $choix = "$(Read-Host 'Votre choix (1, 2 ou 3)')".Trim() }

    $anciens = [ordered]@{ LLM_FOURNISSEUR = $actuel; GEMINI_API_KEY = (Lire-ReglageIa 'GEMINI_API_KEY'); OLLAMA_MODELE = (Lire-ReglageIa 'OLLAMA_MODELE') }
    if ($choix -eq '3') {
        Regler-Ia ([ordered]@{ LLM_FOURNISSEUR = ''; GEMINI_API_KEY = ''; OLLAMA_MODELE = '' })
        Ok 'le chat montrera seulement les articles de loi'
    }
    else {
        if ($choix -eq '1') {
            Write-Host ''
            Write-Host '  Créez une clé gratuite sur https://aistudio.google.com/apikey, puis copiez-la.'
            Write-Host '  Offre gratuite : Google peut lire les questions et s''en servir pour améliorer ses produits.' -ForegroundColor Yellow
            $secret = Read-Host 'Clé Gemini (rien ne s''affiche pendant la saisie)' -AsSecureString
            $cle = (New-Object Net.NetworkCredential('', $secret)).Password.Trim()
            if ($cle -notmatch '^\S{30,}$') { throw 'cette clé est trop courte ou contient un espace. Copiez-la de nouveau en entier.' }
            Regler-Ia ([ordered]@{ LLM_FOURNISSEUR = 'gemini'; GEMINI_API_KEY = $cle; OLLAMA_MODELE = '' })
        }
        else {
            if (-not (Trouver 'ollama')) {
                throw "Ollama n'est pas installé. Tapez : winget install Ollama.Ollama  puis fermez cette fenêtre et relancez 6-reponses.bat."
            }
            if ($SurWindows) {
                $memoire = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
                if ($memoire -lt 8) { Attention "cet ordinateur a $memoire Go de mémoire : il en faut 8 au moins, les réponses risquent d'être très lentes" }
            }
            Info "téléchargement du modèle $ModeleOllama (3,4 Go la première fois)"
            Lancer 'Téléchargement du modèle' 'ollama' @('pull', $ModeleOllama)
            Regler-Ia ([ordered]@{ LLM_FOURNISSEUR = 'ollama'; GEMINI_API_KEY = ''; OLLAMA_MODELE = $ModeleOllama })
        }
        if (-not (Essayer)) {
            Regler-Ia $anciens
            throw 'le modèle n''a pas répondu correctement (raison juste au-dessus). Le réglage précédent est remis.'
        }
        Ok 'le modèle répond : réglage enregistré'
    }
    Write-Host ''
    Write-Host 'Pour l''appliquer, fermez les trois fenêtres noires, puis relancez 2-lancer.bat.' -ForegroundColor Green
}
catch {
    Write-Host ''
    Write-Host "ARRÊT : $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
