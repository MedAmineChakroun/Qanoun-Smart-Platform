# Lance les trois services, chacun dans sa fenêtre, puis ouvre le site. Pour arrêter : fermez les trois fenêtres.
param([switch]$SansNavigateur)
. (Join-Path $PSScriptRoot 'commun.ps1')

$services = @(
    @{ Nom = "Service d'IA"; Port = 8000; Delai = 240; Dossier = $Ia; Programme = $PythonIa; Arguments = '-m uvicorn api:app --host 127.0.0.1 --port 8000' },
    @{ Nom = 'API ASP.NET'; Port = 5290; Delai = 180; Dossier = $Api; Programme = 'dotnet'; Arguments = 'run --launch-profile http' },
    @{ Nom = 'Site'; Port = 5173; Delai = 60; Dossier = $Front; Programme = $Npm; Arguments = 'run dev -- --port 5173 --strictPort' }
)
try {
    if (-not (Test-Path $PythonIa) -or -not (Test-Path (Join-Path $Front 'node_modules'))) { throw 'Lancez d''abord 1-installer.bat.' }
    if ((Lire-ReglageIa 'LLM_FOURNISSEUR') -eq 'ollama' -and -not (Port-Ouvert 11434)) {
        Attention 'Ollama n''est pas ouvert : lancez-le depuis le menu Démarrer, sinon le chat montrera seulement les articles.'
    }
    foreach ($s in $services) {
        Titre $s.Nom
        if (Port-Ouvert $s.Port) { Attention "le port $($s.Port) est déjà utilisé : service déjà lancé, je ne le relance pas"; continue }
        if ($SurWindows) {
            # une fenêtre par service ; elle reste ouverte en cas d'erreur, pour lire le message
            # chemin complet obligatoire : « "npm.cmd" » entre guillemets et sans dossier fait chercher npm dans frontend\node_modules
            $programme = (Get-Command $s.Programme -CommandType Application | Select-Object -First 1).Source
            $commande = "/k title Qanoun-AI - $($s.Nom) && `"$programme`" $($s.Arguments)"
            Start-Process cmd.exe -ArgumentList $commande -WorkingDirectory $s.Dossier | Out-Null
        }
        else {
            $journal = Join-Path ([IO.Path]::GetTempPath()) "qanoun-$($s.Port).log"
            Start-Process sh -ArgumentList "-c `"nohup '$($s.Programme)' $($s.Arguments) > '$journal' 2>&1 &`"" -WorkingDirectory $s.Dossier | Out-Null
        }
        Info "démarrage (jusqu'à $($s.Delai) secondes la première fois)"
        $fin = (Get-Date).AddSeconds($s.Delai)
        while (-not (Port-Ouvert $s.Port)) {
            if ((Get-Date) -gt $fin) { throw "$($s.Nom) ne répond pas sur le port $($s.Port). Lisez l'erreur dans sa fenêtre (tableau des pannes : GUIDE.md)." }
            Start-Sleep -Milliseconds 700
        }
        Ok "$($s.Nom) répond (port $($s.Port))"
    }
    Write-Host ''
    Write-Host 'Tout est lancé : http://localhost:5173' -ForegroundColor Green
    Write-Host 'Documentation de l''API : http://localhost:5290/swagger'
    if (-not $SansNavigateur -and $SurWindows) { Start-Process 'http://localhost:5173' }
}
catch {
    Write-Host ''
    Write-Host "ARRÊT : $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
