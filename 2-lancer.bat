@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\lancer.ps1" %*
echo.
pause
