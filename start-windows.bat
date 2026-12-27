@echo off
rem Double-click this file to start My Finance Kingdom on Windows.
title My Finance Kingdom
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js is missing. Get the version marked "LTS" from https://nodejs.org and install it.
  echo   Then double-click this file again.
  echo.
  pause
  exit /b 1
)
node start.js %*
pause
