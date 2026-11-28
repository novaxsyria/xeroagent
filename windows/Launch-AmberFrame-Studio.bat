@echo off
setlocal
title AmberFrame Animation Studio — Local Windows RTX 3060 Edition
echo ====================================================================
echo   AmberFrame Animation Studio (100%% Local Windows RTX 3060 Mode)
echo ====================================================================
echo.

cd /d "%~dp0.."

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 22+ is required. Download from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies locally...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo Checking local NVIDIA GPU...
where nvidia-smi >nul 2>nul
if not errorlevel 1 (
  nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader
) else (
  echo [WARN] nvidia-smi not found in PATH.
)

echo.
echo Starting AmberFrame Studio locally on http://localhost:3000 ...
echo Opening browser in 3 seconds...
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm run dev
pause
