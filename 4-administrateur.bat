@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\administrateur.ps1" %*
echo.
pause
