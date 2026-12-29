@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\reponses.ps1" %*
echo.
pause
