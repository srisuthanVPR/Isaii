# GramaForge AI — Local Setup, Security & Backup Guide

## 1. Local Windows Development Setup (VS Code)

### Prerequisites
- Node.js 20+ LTS (`node -v`, `npm -v`)
- Python 3.11+ (`python --version`)
- MongoDB Community Server 7.0+ running on `127.0.0.1:27017` (or a MongoDB Atlas connection string in `backend/.env`)

### Step 1: Configure Environment Variables
Run `setup.ps1` or manually copy `.env.example` to `.env` in root, `backend/`, `frontend/`, and `ai-service/`.
Update `JWT_SECRET` and `AI_SERVICE_API_KEY` before production deployment.

### Step 2: Python AI Microservice (Port 8000)
```powershell
cd ai-service
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### Step 3: Node.js Express Backend (Port 5000)
```powershell
cd backend
npm install
npm run seed
npm run dev
```
Swagger API Documentation is served at `http://localhost:5000/api/docs`.

### Step 4: React Vite Frontend (Port 5173)
```powershell
cd frontend
npm install
npm run dev
```

### Step 5: Single-Command Startup
From the workspace root (`d:\isaiii`):
```powershell
npm run dev
```
Or launch `start.bat`.

## 2. Data Backup & Recovery Policy
- **MongoDB Snapshots**: Schedule daily `mongodump --uri="$MONGO_URI" --archive=backup-$(date +%F).gz --gzip`.
- **Restore**: `mongorestore --uri="$MONGO_URI" --archive=backup-YYYY-MM-DD.gz --gzip`.
- **Uploaded Inspection Media**: Back up `backend/uploads/` daily.
- **PII & Consent**: Artisan names appear on public Digital Product Passports only when `consentDisplayNameOnPassport === true`.
