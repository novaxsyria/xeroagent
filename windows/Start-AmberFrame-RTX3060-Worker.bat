@echo off
setlocal
title AmberFrame Local Windows RTX 3060 Render Worker
echo ====================================================================
echo   AmberFrame Local Windows RTX 3060 Render Worker Launcher
echo ====================================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 22+ is not installed or not in PATH.
  echo Download Node.js LTS from https://nodejs.org/ and re-run this file.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do echo   Node.js  : %%v

where ffmpeg >nul 2>nul
if errorlevel 1 (
  if exist "C:\ffmpeg\bin\ffmpeg.exe" (
    echo   FFmpeg   : C:\ffmpeg\bin\ffmpeg.exe
  ) else (
    echo   [WARN] FFmpeg was not found in PATH or C:\ffmpeg\bin.
    echo          Install on Windows: winget install Gyan.FFmpeg
  )
) else (
  for /f "delims=" %%f in ('where ffmpeg') do (
    echo   FFmpeg   : %%f
    goto :ffmpeg_done
  )
)
:ffmpeg_done

set "SCRIPT_DIR=%~dp0"
set "WORKER_JS=%SCRIPT_DIR%amberframe-windows-worker.mjs"
if not exist "%WORKER_JS%" (
  set "WORKER_JS=%SCRIPT_DIR%..\worker\amberframe-windows-worker.mjs"
)

if not exist "%WORKER_JS%" (
  echo.
  echo [ERROR] Could not locate amberframe-windows-worker.mjs next to this launcher.
  echo Download both Start-AmberFrame-RTX3060-Worker.bat and amberframe-windows-worker.mjs
  echo into the same folder on your Windows PC, then double-click this .bat file.
  pause
  exit /b 1
)

REM Safely validate worker file is real JavaScript (no exclamation marks so batch never mangles syntax)
node -e "const fs=require('fs');const s=fs.readFileSync(process.argv[1],'utf8').trimStart();if(s.startsWith('<')||s.indexOf('AMBERFRAME_WORKER_SIGNATURE=')===-1){process.exit(42);}" "%WORKER_JS%"
if errorlevel 42 (
  echo.
  echo [ERROR] CORRUPT OR OUTDATED WORKER FILE DETECTED:
  echo         "%WORKER_JS%"
  echo         It contains HTML or an outdated worker instead of AmberFrame Worker v2.1 JavaScript.
  echo.
  echo   FIX:
  echo     1. Delete "%WORKER_JS%" ^(and any "amberframe-windows-worker (1).mjs" copies^).
  echo     2. Click "1. Download Verified Worker (.mjs)" in AmberFrame Export Studio.
  echo     3. Double-click Start-AmberFrame-RTX3060-Worker.bat again.
  echo.
  pause
  exit /b 1
)

echo.
echo Launching Local Windows Render Worker on http://127.0.0.1:47831 ...
echo (Open http://127.0.0.1:47831/ in your browser for the built-in Local RTX 3060 Export Studio.)
echo.
node "%WORKER_JS%"
if errorlevel 1 (
  echo.
  echo [ERROR] Worker exited with error code %ERRORLEVEL%.
)
pause
