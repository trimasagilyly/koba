@echo off
rem Starts PoliSim. The first start installs what is missing.
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install the LTS version from https://nodejs.org and start this file again.
  pause
  exit /b 1
)
node cli\app.ts start %*
if errorlevel 1 pause
