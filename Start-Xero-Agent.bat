@echo off
setlocal
title Xero Agent - Local AmberFrame
cd /d "%~dp0"
set "PORT=3002"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is missing. Install Node.js 22.12 or newer.
  pause
  exit /b 1
)

node --import tsx --input-type=module -e "await import('lightningcss'); await import('@resvg/resvg-js'); await import('vite');" >nul 2>nul
if errorlevel 1 (
  echo Installing dependencies in this new project folder...
  call npm ci --legacy-peer-deps
  if errorlevel 1 (
    echo [ERROR] Dependency installation failed. The server was not started.
    pause
    exit /b 1
  )
)

echo Open http://127.0.0.1:3002 and choose Xero Studio.
node --import tsx server.ts
set "XERO_EXIT=%ERRORLEVEL%"
if not "%XERO_EXIT%"=="0" (
  echo [ERROR] AmberFrame exited with code %XERO_EXIT%.
  pause
)
exit /b %XERO_EXIT%
