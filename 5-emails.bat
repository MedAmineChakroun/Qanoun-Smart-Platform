@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\emails.ps1" %*
echo.
pause
