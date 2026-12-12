@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
    echo Sightline needs Node.js to run its local game server.
    pause
    exit /b 1
)
node "%~dp0tools\lan-launcher.cjs"
if errorlevel 1 pause
