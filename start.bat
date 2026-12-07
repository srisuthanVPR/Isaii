@echo off
title GramaForge AI - Local ERP Launcher
cd /d "%~dp0"

echo ==================================================
echo   GramaForge AI - Starting Local Services
echo ==================================================

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Install Node.js 20+ LTS from https://nodejs.org/ and run setup.ps1.
  pause
  exit /b 1
)

if not exist "ai-service\venv\Scripts\python.exe" (
  echo [ERROR] Python virtual environment not found at ai-service\venv.
  echo Please run: powershell -ExecutionPolicy Bypass -File setup.ps1
  pause
  exit /b 1
)

if not exist "node_modules\concurrently" (
  echo [INFO] Installing root dependencies...
  call npm install
)

powershell -NoProfile -Command "if (-not (Test-NetConnection 127.0.0.1 -Port 27017 -WarningAction SilentlyContinue).TcpTestSucceeded) { Write-Host '[WARN] Local MongoDB not listening on 127.0.0.1:27017. Ensure MongoDB is running or Atlas MONGO_URI is configured in backend\.env.' -ForegroundColor Yellow }"

echo Starting Frontend (5173), Backend (5000), and Python AI Service (8000)...
call npm run dev
pause
