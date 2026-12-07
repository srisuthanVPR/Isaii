# GramaForge AI – Technical Architecture

> **Positioning:** Commercial Rural Manufacturing ERP  
> **Tagline:** Intelligent Manufacturing. Stronger Rural Livelihoods.

## 1. System Topology (Local Windows Deployment)
- **Frontend (`http://localhost:5173`):** React 18, Vite, Tailwind CSS, React Router, Recharts, React Flow, IndexedDB (`idb`) offline queue, PWA Service Worker.
- **Backend (`http://127.0.0.1:5000`):** Node.js, Express.js, Mongoose ODM, JWT + bcrypt RBAC, cluster-level tenant isolation, Socket.IO, `node-cron`, Multer, Swagger (`/api/docs`).
- **AI Microservice (`http://127.0.0.1:8000`):** Python FastAPI authenticated via `X-AI-Service-Key` for OR-Tools CP-SAT/MIP optimization, SimPy discrete-event simulation, Scikit-learn forecasting & anomaly detection, OpenCV inspection & SSIM comparison, and Tamil/English NLU.
- **Database (`mongodb://127.0.0.1:27017/gramaforge`):** MongoDB 8.0 (or MongoDB Atlas).

## 2. Methodological Separation
| Capability | Underlying Engine | Deterministic / Probabilistic |
|---|---|---|
| Payroll, Quotations, BOM Math, Stock Guards | Node.js `financeService`, `feasibilityService`, `inventoryService` | 100% Deterministic |
| Disruption Recovery, Swarm & Livelihood Allocation | Google OR-Tools CP-SAT & MIP | Mathematical Optimization |
| What-If Production Scenarios | Python SimPy | Discrete-Event Simulation |
| Demand Forecasting & Payment Anomaly Checks | Scikit-learn Ridge & IsolationForest | Machine Learning (with moving-average baseline comparison) |
| Quality Inspection & Post-Repair Comparison | OpenCV Heuristic / SSIM (+ separate YOLO training script) | Heuristic Computer Vision (requires human sign-off) |

## 3. Security & Data Isolation
- Role-based access control across `super_admin`, `cluster_admin`, `artisan`, `customer`, `supplier`.
- Cross-cluster tenant isolation (`enforceClusterScope`) prevents cluster admins from reading or mutating other clusters' orders, materials, tasks, or payroll.
- Duplicate wage prevention via `Payment.periodKey` unique partial index; duplicate inventory/sync prevention via `referenceKey` / `idempotencyKey`.
- Public QR Product Passport (`/verify/:passportId`) strips internal manufacturing costs, customer PII, and unconsented artisan names.
