@echo off
setlocal
cd /d "%~dp0"
title Veritas Tutor - Local Preview
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js and reopen this launcher.
  pause
  exit /b 1
)
set "PORT=4180"
echo Starting Veritas Tutor on http://127.0.0.1:4180/
echo This is the local sample UI. Keep this window open.
start "" "http://127.0.0.1:4180/"
node server.mjs
echo.
echo The server has stopped. Any startup error is shown above.
pause
