# Crée le compte administrateur, qui vérifie les avocats sur http://localhost:5173/admin/avocats
# Relancé avec la même adresse, il remplace le mot de passe. Aucun mot de passe n'est écrit dans un fichier.
. (Join-Path $PSScriptRoot 'commun.ps1')

try {
    Titre 'Compte administrateur'
    if (-not (Test-Path (Join-Path $Api 'bin'))) { throw 'Lancez d''abord 1-installer.bat.' }
    $localdb = Trouver-LocalDb
    if ($localdb) { [void](Lire $localdb @('start', 'MSSQLLocalDB')) }

    # --no-build : fonctionne aussi pendant que l'API tourne. Pas de redirection : le programme pose des questions à l'écran.
    $ErrorActionPreference = 'Continue'
    & dotnet run --no-build --project $Api --launch-profile http -- creer-admin
    if ($LASTEXITCODE -ne 0) { throw 'le compte n''a pas été créé. Lisez le message juste au-dessus.' }

    Write-Host ''
    Write-Host 'Connectez-vous avec ce compte : http://localhost:5173/sign-in' -ForegroundColor Green
}
catch {
    Write-Host ''
    Write-Host "ARRÊT : $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
