$ErrorActionPreference = "Stop"
Write-Host "=== GramaForge AI Local Windows Setup ===" -ForegroundColor Green

# 1. Verify Node.js & Python
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Please install Node.js 20+ LTS from https://nodejs.org/ and re-run setup.ps1." -ForegroundColor Yellow
    exit 1
}
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Python is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Please install Python 3.11+ from https://www.python.org/downloads/ and re-run setup.ps1." -ForegroundColor Yellow
    exit 1
}

Write-Host "[OK] Node $(node -v) | Python $(python --version)" -ForegroundColor Cyan

# 2. Check local MongoDB service / port 27017
$mongoService = Get-Service -Name "MongoDB" -ErrorAction SilentlyContinue
$mongoPortOpen = (Test-NetConnection -ComputerName 127.0.0.1 -Port 27017 -WarningAction SilentlyContinue).TcpTestSucceeded
if ($mongoPortOpen) {
    Write-Host "[OK] Local MongoDB detected on 127.0.0.1:27017" -ForegroundColor Cyan
} elseif ($mongoService) {
    Write-Host "[WARN] MongoDB Windows service exists (status: $($mongoService.Status)) but 27017 is not listening." -ForegroundColor Yellow
    Write-Host "Start it with: net start MongoDB (or use MongoDB Atlas in backend/.env)" -ForegroundColor Yellow
} else {
    Write-Host "[INFO] Local MongoDB not detected on 127.0.0.1:27017." -ForegroundColor Yellow
    Write-Host "Install MongoDB Community Server OR set a MongoDB Atlas MONGO_URI in backend/.env." -ForegroundColor Yellow
}

# 3. Create .env files from templates if missing
$envPairs = @(
    @{ src = ".env.example"; dst = ".env" },
    @{ src = "backend\.env.example"; dst = "backend\.env" },
    @{ src = "frontend\.env.example"; dst = "frontend\.env" },
    @{ src = "ai-service\.env.example"; dst = "ai-service\.env" }
)
foreach ($p in $envPairs) {
    if ((Test-Path $p.src) -and -not (Test-Path $p.dst)) {
        Copy-Item $p.src $p.dst
        Write-Host "[CREATED] $($p.dst) from $($p.src)" -ForegroundColor Green
    }
}

# 4. Install Node.js dependencies
Write-Host "Installing root concurrently runner..." -ForegroundColor Cyan
npm.cmd install
Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
npm.cmd --prefix backend install
Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
npm.cmd --prefix frontend install

# 5. Setup Python virtual environment in ai-service\venv
$venvPath = "ai-service\venv"
if (-not (Test-Path "$venvPath\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment at $venvPath..." -ForegroundColor Cyan
    python -m venv $venvPath
}
Write-Host "Installing Python AI dependencies into $venvPath..." -ForegroundColor Cyan
& "$venvPath\Scripts\python.exe" -m pip install --upgrade pip
& "$venvPath\Scripts\python.exe" -m pip install -r ai-service\requirements.txt

Write-Host ""
Write-Host "=== Setup Complete! ===" -ForegroundColor Green
Write-Host "1. Ensure MongoDB is running (or Atlas MONGO_URI is set in backend\.env)."
Write-Host "2. Seed sample data: npm run seed"
Write-Host "3. Start all 3 services: npm run dev  (or double-click start.bat)"
