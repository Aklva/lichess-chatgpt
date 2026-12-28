@echo off
setlocal
set "USERSCRIPT=%~dp0dist\lichess-chatgpt.user.js"
powershell.exe -NoProfile -Command "$file = Get-Item -LiteralPath $env:USERSCRIPT -ErrorAction Stop; Start-Process ([uri]$file.FullName).AbsoluteUri"
if errorlevel 1 pause
