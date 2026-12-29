@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\verifier.ps1" %*
echo.
pause
