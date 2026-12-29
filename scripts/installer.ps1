# Installe les trois parties de Qanoun-AI. Peut être relancé sans risque : rien n'est perdu.
#   1-installer.bat            version légère (réponses = extraits de loi)
#   1-installer.bat -Complet   + recherche par le sens (e5) et réponses rédigées (Qwen), environ 5 Go
param([switch]$Complet)
. (Join-Path $PSScriptRoot 'commun.ps1')

try {
    Titre '1/6  Programmes nécessaires'
    $manque = 0
    $node = if (Trouver 'node') { Lire 'node' @('--version') } else { '' }
    if ($node -match '^v(\d+)' -and [int]$Matches[1] -ge 18) { Ok "Node.js $node" }
    else { $manque++; Echec 'Node.js 18 ou plus récent   ->  winget install OpenJS.NodeJS.LTS' }

    $python = Trouver-Python -PourModele:$Complet
    if ($python) { Ok "Python $($python.Version)" }
    else { $manque++; Echec 'Python 3.10 ou plus récent  ->  winget install Python.Python.3.12' }

    $sdk = if (Trouver 'dotnet') { Lire 'dotnet' @('--list-sdks') } else { '' }
    $aspnet = if (Trouver 'dotnet') { Lire 'dotnet' @('--list-runtimes') } else { '' }
    if ($sdk -match '(?m)^(8|9|1\d)\.' -and $aspnet -match 'Microsoft\.AspNetCore\.App 8\.') { Ok '.NET SDK et ASP.NET Core 8' }
    else { $manque++; Echec '.NET 8 SDK                  ->  winget install Microsoft.DotNet.SDK.8' }

    $localdb = Trouver-LocalDb
    if ($localdb) { Ok 'SQL Server LocalDB' }
    else {
        $manque++
        Echec 'SQL Server LocalDB  ->  Visual Studio Installer, charge de travail « Développement web et ASP.NET »,'
        Write-Host '          ou SqlLocalDB.msi : https://learn.microsoft.com/sql/database-engine/configure-windows/sql-server-express-localdb'
    }
    if ($manque) { throw "$manque programme(s) à installer. Ensuite, fermez cette fenêtre et relancez 1-installer.bat." }
    if ($Complet -and $python.Version -notin '3.10', '3.11', '3.12') {
        Attention "Mode complet avec Python $($python.Version) : llama-cpp-python n'a peut-être pas de version toute prête. Python 3.12 est plus sûr."
    }

    Titre '2/6  Clés secrètes (créées sur cet ordinateur, jamais dans le projet)'
    $cle = Lire-CleService
    if ($cle.Length -ge 32) { Ok 'clé de service déjà présente (ia/.env)' }
    else {
        $cle = Nouvelle-Cle
        $env_ia = Join-Path $Ia '.env'
        $autres = if (Test-Path $env_ia) { @([IO.File]::ReadAllLines($env_ia) | Where-Object { $_ -notmatch '^\s*AI_API_KEY\s*=' }) } else { @() }
        Ecrire-Utf8 $env_ia ((@("AI_API_KEY=$cle") + $autres) -join "`n")
        Ok 'clé de service créée (ia/.env)'
    }
    $secrets = Lire 'dotnet' @('user-secrets', 'list', '--project', $Api)
    if ($secrets -match '(?m)^Jwt:Key = \S{32,}') { Ok 'clé du JWT déjà présente' }
    else {
        Lancer 'Enregistrement de la clé du JWT' 'dotnet' @('user-secrets', 'set', 'Jwt:Key', (Nouvelle-Cle 48), '--project', $Api) -Silencieux
        Ok 'clé du JWT créée'
    }
    Lancer 'Enregistrement de la clé de service' 'dotnet' @('user-secrets', 'set', 'AiService:ApiKey', $cle, '--project', $Api) -Silencieux
    Ok "la même clé de service est connue de l'API"

    Titre "3/6  Service d'IA (Python)"
    if (-not (Test-Path $PythonIa)) { Lancer "Création de l'environnement Python" $python.Programme ($python.Debut + @('-m', 'venv', (Join-Path $Ia '.venv'))) }
    Lancer 'pip' $PythonIa @('-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '-r', 'requirements.txt') $Ia
    if ($Complet) {
        Info 'téléchargement des bibliothèques du modèle (long)'
        Lancer 'pip (mode complet)' $PythonIa @('-m', 'pip', 'install', '--disable-pip-version-check', '--prefer-binary', '-r', 'requirements-complet.txt',
            '--extra-index-url', 'https://abetlen.github.io/llama-cpp-python/whl/cpu') $Ia
        $modele = Join-Path (Join-Path $Ia 'models') 'qwen2.5-3b-instruct-q4_k_m.gguf'
        if (Test-Path $modele) { Ok 'modèle Qwen déjà téléchargé' }
        else {
            New-Item -ItemType Directory -Force (Split-Path $modele) | Out-Null
            Info 'téléchargement du modèle Qwen 2.5 3B (2,1 Go)'
            # curl.exe reprend un téléchargement interrompu (-C -)
            $curl = if ($SurWindows) { 'curl.exe' } else { 'curl' }
            Lancer 'Téléchargement du modèle' $curl @('-L', '--fail', '-C', '-', '-o', "$modele.partiel",
                'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf')
            Move-Item "$modele.partiel" $modele
        }
        Lancer "Construction de l'index" $PythonIa @('scripts/ingest.py') $Ia
    }
    else { Lancer "Construction de l'index" $PythonIa @('scripts/ingest.py', '--sans-vecteurs') $Ia }
    Ok "service d'IA prêt"

    Titre '4/6  Site (React)'
    $env_front = Join-Path $Front '.env'
    if (-not (Test-Path $env_front)) { Copy-Item (Join-Path $Front '.env.example') $env_front }
    Lancer 'npm install' $Npm @('install', '--no-audit', '--no-fund') $Front
    Ok 'site prêt'

    Titre '5/6  API (ASP.NET Core)'
    Lancer 'dotnet build' 'dotnet' @('build', $Api, '--nologo', '-v', 'minimal')
    Ok "l'API compile"

    Titre '6/6  Base de données'
    [void](Lire $localdb @('create', 'MSSQLLocalDB'))      # sans effet si l'instance existe déjà
    try { Lancer 'Démarrage de LocalDB' $localdb @('start', 'MSSQLLocalDB') -Silencieux; Ok 'LocalDB démarre' }
    catch { Attention 'LocalDB n''a pas démarré tout de suite ; l''API réessaiera au lancement (voir le tableau des pannes dans GUIDE.md)' }
    Ok 'les tables seront créées au premier lancement'

    Write-Host ''
    Write-Host 'Installation terminée. Lancez maintenant 2-lancer.bat' -ForegroundColor Green
    Write-Host 'Pour vérifier les avocats, créez aussi votre compte administrateur : 4-administrateur.bat'
    Write-Host 'Pour envoyer de vrais e-mails (facultatif) : 5-emails.bat'
    if (-not (Lire-ReglageIa 'LLM_FOURNISSEUR')) { Write-Host 'Pour que le chat rédige ses réponses : 6-reponses.bat' }
}
catch {
    Write-Host ''
    Write-Host "ARRÊT : $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
