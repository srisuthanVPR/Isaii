# GramaForge AI – Intelligent Rural Manufacturing ERP

> **Tagline:** Intelligent Manufacturing. Stronger Rural Livelihoods.

GramaForge AI is a production-oriented MERN + Python FastAPI ERP platform built for rural manufacturing cooperatives, village artisan clusters, raw material suppliers, and buyers.

## 1. Required Software & Versions
- **Node.js:** v20+ LTS (`node -v`, `npm -v`)
- **Python:** 3.11+ (verified on Python 3.14.10)
- **MongoDB:** MongoDB Community Server 7.0+ (`127.0.0.1:27017`) or MongoDB Atlas URI

## 2. Core Capabilities
- **Order Feasibility & Smart Quotations:** Expands multi-item Bills of Materials (wastage & conversion factors), verifies inventory & cluster capacity, and generates Express, Standard, and Economy quotations preserving agreed artisan wages.
- **Connected Order-to-Delivery Lifecycle:** Confirming an order automatically reserves BOM materials, flags shortages for procurement, and spawns stage-dependent tasks (`Cutting → Stitching → Finishing`).
- **Self-Healing Production & Cluster Collaboration:** Detects operational disruptions and uses Google OR-Tools CP-SAT to generate distinct recovery plans requiring administrator approval and constraint revalidation before execution.
- **Livelihood-Aware Scheduling & Payroll:** Balances delivery deadlines with fair artisan workload, voluntary income goals, daily/hourly/piece-rate/hybrid payroll, duplicate-wage protection, and dispute resolution.
- **Closed-Loop Quality Management:** Batch/stage/machine defect traceability, Pareto analytics, automatic rework tasks, post-repair SSIM comparison, and human supervisor sign-off.
- **Circular Material Recovery & Exchange:** Tracks leftover material dimensions/grades and coordinates cross-village material transfers without double-counting.
- **Voice-First Offline Artisan Portal & QR Traceability:** Tamil and English voice/text assistant, IndexedDB offline queue with idempotency keys, and public QR Product Passports.

## 3. Local Windows Setup & Startup
### Environment Files
Run `setup.ps1` (or copy `.env.example` to `.env` in root, `backend/`, `frontend/`, `ai-service/`).

### Installation & Database Seeding
```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

### Single-Command Startup
```powershell
npm run dev
```
Or double-click **`start.bat`**.

- **Web Application:** `http://localhost:5173`
- **Backend API & Swagger Docs:** `http://localhost:5000/api/docs` (`GET http://localhost:5000/api/health`)
- **Python AI Microservice:** `http://127.0.0.1:8000/docs` (`GET http://127.0.0.1:8000/health`)

## 4. Local sample workspace

Run `npm run demo` from the repository root after installing the frontend and backend dependencies. With `mongod` on PATH (or `MONGOD_PATH` set), the command opens the sample workspace at http://127.0.0.1:5174 and stores records in the dedicated local `gramaforge_sample` database under the ignored `.demo-data` directory. It loads the examples on the first run and preserves subsequent edits. Use the local accounts below. The workspace runs with the ERP fallback paths when the local AI service is unavailable. To connect a running local FastAPI instance, provide its matching key through `DEMO_AI_SERVICE_API_KEY`.

### Demo accounts
Password for all demo accounts: `Demo@123`
- **Super Admin:** `superadmin@gramaforge.demo`
- **Cluster Admin (Erode):** `admin.erode@gramaforge.demo`
- **Cluster Admin (Kanchipuram):** `admin.kanchi@gramaforge.demo`
- **Artisan:** `artisan1@gramaforge.demo`
- **Customer:** `customer1@gramaforge.demo`
- **Supplier:** `supplier1@gramaforge.demo`

Public QR Passport Sample: `http://localhost:5173/verify/GF-PASS-DEMO01`

## 5. Documentation & Internal Benchmarks
- Technical Architecture: [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md)
- Deployment & Backup Policy: [docs/DEPLOYMENT_AND_BACKUP.md](docs/DEPLOYMENT_AND_BACKUP.md)
- Measured Internal Benchmarks: [docs/BENCHMARK_RESULTS.md](docs/BENCHMARK_RESULTS.md)


### Development data and verification

Run the seed command only with an empty, disposable development database configured in backend/.env. The seed replaces records in the configured database.

Run npm test from the repository root or backend directory. The runner starts a temporary loopback MongoDB using mongod on PATH, then cleans it up. Set MONGOD_PATH if the executable is installed outside PATH. Set MONGO_TEST_URI only for a disposable test server. The suite always uses a unique database name. Outbound AI calls are isolated in the default backend run. Run `npm --prefix backend test -- --with-local-ai --detectOpenHandles` to also exercise the authenticated waste flow against real FastAPI. The runner starts FastAPI on loopback with a temporary key, using Python on PATH (or PYTHON_PATH) with the AI requirements installed. Run `npm run test:ai` for Python checks and `npm --prefix frontend run build` for the frontend.