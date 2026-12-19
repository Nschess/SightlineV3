@echo off
echo Use only the new This PC only link below. Check the HOST ID in the game.
call "%~dp0SIGHTLINE.bat" host local
if errorlevel 1 (
  pause
  exit /b 1
)
