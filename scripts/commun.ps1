# Fonctions communes aux scripts d'installation, de lancement et de vérification (PowerShell 5.1 et 7).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'          # sinon Invoke-WebRequest est très lent
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$env:PYTHONIOENCODING = 'utf-8'

$Racine = Split-Path -Parent $PSScriptRoot
$Front = Join-Path $Racine 'frontend'
$Ia = Join-Path $Racine 'ia'
$Api = Join-Path (Join-Path $Racine 'backend') '9anoun_backend'
$SurWindows = ($null -eq $IsWindows) -or $IsWindows
$PythonIa = if ($SurWindows) { Join-Path $Ia '.venv\Scripts\python.exe' } else { Join-Path $Ia '.venv/bin/python' }
$Npm = if ($SurWindows) { 'npm.cmd' } else { 'npm' }

function Titre($texte) { Write-Host ''; Write-Host "== $texte" -ForegroundColor Cyan }
function Ok($texte) { Write-Host "  OK      $texte" -ForegroundColor Green }
function Info($texte) { Write-Host "  ...     $texte" }
function Attention($texte) { Write-Host "  ATTENTION  $texte" -ForegroundColor Yellow }
function Echec($texte) { Write-Host "  MANQUE  $texte" -ForegroundColor Red }

function Trouver($nom) { [bool](Get-Command $nom -ErrorAction SilentlyContinue) }

# Lance un programme et s'arrête avec un message clair s'il échoue.
function Lancer {
    param([string]$Quoi, [string]$Programme, [string[]]$Arguments, [string]$Dossier = $Racine, [switch]$Silencieux)
    $avant = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'           # les programmes écrivent souvent des avertissements sur stderr
    Push-Location $Dossier
    try {
        if ($Silencieux) { & $Programme @Arguments | Out-Null } else { & $Programme @Arguments | Out-Host }
        $code = $LASTEXITCODE
    }
    finally { Pop-Location; $ErrorActionPreference = $avant }
    if ($code -ne 0) { throw "$Quoi a échoué (code $code). Lisez le message juste au-dessus." }
}

function Lire($programme, [string[]]$arguments) {
    $avant = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { return (& $programme @arguments 2>$null | Out-String).Trim() } catch { return '' } finally { $ErrorActionPreference = $avant }
}

# Le « python.exe » du Microsoft Store n'est qu'un raccourci vers le magasin : on vérifie qu'il répond vraiment.
function Trouver-Python([switch]$PourModele) {
    $essais = @(@('py', '-3'), @('python'), @('python3'))
    if ($PourModele) { $essais = @(@('py', '-3.12'), @('py', '-3.11')) + $essais }
    foreach ($essai in $essais) {
        $essai = @($essai)
        if (-not (Trouver $essai[0])) { continue }
        $debut = @($essai | Select-Object -Skip 1)
        $version = Lire $essai[0] ($debut + @('-c', 'import sys; print(sys.version_info[0]*100 + sys.version_info[1])'))
        if ($version -match '^\d+$' -and [int]$version -ge 310) {
            return @{ Programme = $essai[0]; Debut = $debut; Version = "3.$([int]$version - 300)" }
        }
    }
    return $null
}

function Trouver-LocalDb {
    if (Trouver 'sqllocaldb') { return 'sqllocaldb' }
    if (-not $SurWindows) { return $null }
    $trouve = Get-ChildItem "$env:ProgramFiles\Microsoft SQL Server\*\Tools\Binn\SqlLocalDB.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($trouve) { return $trouve.FullName }
    return $null
}

function Port-Ouvert([int]$port) {
    foreach ($adresse in '127.0.0.1', '::1') {
        $famille = if ($adresse -eq '::1') { 'InterNetworkV6' } else { 'InterNetwork' }
        $client = $null
        try {
            $client = New-Object Net.Sockets.TcpClient ([Net.Sockets.AddressFamily]::$famille)
            if ($client.ConnectAsync($adresse, $port).Wait(800) -and $client.Connected) { return $true }
        }
        catch { } finally { if ($client) { $client.Close() } }
    }
    return $false
}

function Nouvelle-Cle([int]$octets = 32) {
    $tampon = New-Object byte[] $octets
    $hasard = [Security.Cryptography.RandomNumberGenerator]::Create()
    $hasard.GetBytes($tampon)
    return -join ($tampon | ForEach-Object { $_.ToString('x2') })
}

function Ecrire-Utf8($chemin, $texte) { [IO.File]::WriteAllText($chemin, $texte, (New-Object Text.UTF8Encoding $false)) }

# Change des lignes de ia/.env sans toucher aux autres (ni à la clé de service). Une valeur vide retire la ligne.
function Regler-Ia($reglages) {
    $fichier = Join-Path $Ia '.env'
    $lignes = if (Test-Path $fichier) { @([IO.File]::ReadAllLines($fichier)) } else { @() }
    foreach ($nom in $reglages.Keys) {
        $lignes = @($lignes | Where-Object { $_ -notmatch "^\s*$nom\s*=" })
        if ($reglages[$nom]) { $lignes += "$nom=$($reglages[$nom])" }
    }
    Ecrire-Utf8 $fichier (($lignes -join "`n") + "`n")
}

function Lire-ReglageIa($nom) {
    $fichier = Join-Path $Ia '.env'
    if (-not (Test-Path $fichier)) { return '' }
    foreach ($ligne in [IO.File]::ReadAllLines($fichier)) { if ($ligne -match "^\s*$nom\s*=\s*(.*?)\s*$") { return $Matches[1] } }
    return ''
}

function Lire-CleService {
    $fichier = Join-Path $Ia '.env'
    if (-not (Test-Path $fichier)) { return '' }
    foreach ($ligne in [IO.File]::ReadAllLines($fichier)) {
        if ($ligne -match '^\s*AI_API_KEY\s*=\s*(\S+)') { return $Matches[1] }
    }
    return ''
}

# Extraire un nouveau zip par-dessus l'ancien dossier ne supprime rien : on retire ici les fichiers qui n'existent plus.
$PagesRetirees = @('src/pages/search', 'src/components/admin/AdminPage.jsx', 'src/components/admin/WeekColumns.jsx', 'src/components/common/StatTile.jsx')
foreach ($page in $PagesRetirees) {
    $chemin = Join-Path $Front $page
    if (Test-Path -LiteralPath $chemin) { Remove-Item -LiteralPath $chemin -Recurse -Force -ErrorAction SilentlyContinue }
}
