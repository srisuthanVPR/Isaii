# GramaForge AI – Internal Codebase & Architecture Audit Report

> **Audit Date:** 2026-12-04  
> **Scope:** Full inspection of `frontend/`, `backend/`, `ai-service/`, MongoDB schemas, security, workflows, and UX.  
> **Note:** Internal engineering report only (not exposed as a public route).

---

## 1. Fully Implemented Features
- **Authentication & RBAC:** JWT + bcrypt authentication (`User`, `authController.js`, `middleware/auth.js`) across `super_admin`, `cluster_admin`, `artisan`, `customer`, `supplier`.
- **Cluster-Level Tenant Isolation:** `enforceClusterScope` blocks cross-cluster read/write access by cluster admins.
- **Deterministic Payroll Math:** `financeService.calculateArtisanWage` supports `piece_rate`, `daily`, and `hybrid` wages plus overtime without LLM arithmetic.
- **Atomic Inventory Guards:** `inventoryService.recordStockMovement` and `reserveMaterialForOrder` prevent negative stock and duplicate `referenceKey` movements.
- **OR-Tools CP-SAT & MIP + SimPy Engines:** `ai-service` executes real Google OR-Tools optimizations and SimPy discrete-event simulations with authenticated `X-AI-Service-Key` and deterministic fallbacks.
- **Offline-First Artisan PWA:** IndexedDB (`offlineDb.js`) + Service Worker (`sw.js`) + batch sync with `idempotencyKey` deduplication.

## 2. Partially Implemented & Disconnected Workflows (Critical Gaps Fixed in This Upgrade)
1. **Disconnected Order → BOM → Reservation → Stage Production Lifecycle:**
   - *Finding:* `updateOrderStatus` transitioned orders to `Confirmed` without calculating full Bill of Materials (`Product.billOfMaterials`), checking shortages/lead times, reserving available inventory, or spawning stage-dependent `ProductionTask` records (`Cutting → Stitching → Finishing`).
   - *Fix:* Implement `orderFeasibilityService` + automatic BOM reservation & stage task creation when an order is confirmed.
2. **Incomplete Bill of Materials & Material Lifecycle:**
   - *Finding:* `Product.billOfMaterials` lacked `wastagePercent` and `manufacturingStages` (stage name, durationMinutes, requiredSkill, sequenceOrder); `RawMaterial` lacked `leadTimeDays` and `expiryDate`.
   - *Fix:* Extend `Product` and `RawMaterial` schemas safely and seed multi-item BOMs (fabric, thread, buttons, packaging) + stages.
3. **Closed-Loop Quality Traceability & Post-Repair Rework Gap:**
   - *Finding:* `QualityReport` did not record `productionBatch`, `materialBatch`, `manufacturingStage`, `machineName`, `postRepairImageUrl`, or `ssimScore`, and lacked a post-repair inspection submission endpoint to verify rework completion.
   - *Fix:* Extend `QualityReport` schema + add `POST /api/quality/:id/post-repair` with aligned SSIM comparison (in `ai-service`) + human sign-off.
4. **Duplicate Wage Calculation Risk:**
   - *Finding:* `Payment` had no duplicate-period/task guard (`periodKey` / overlapping period check for an artisan).
   - *Fix:* Add duplicate wage generation prevention (`periodKey` unique sparse/partial index + overlap validation) and payment audit history.
5. **Material Recovery Lifecycle & Knowledge Base Gap:**
   - *Finding:* `WasteMaterial` lacked `dimensions`, `colour`, `storageLocation`, and explicit lifecycle linkage from `Purchased → Reserved → Issued → Consumed → Reusable leftover → Reused/Transferred → Disposed`.
   - *Fix:* Extend `WasteMaterial` and `waste_service.py` to match on dimensions, skills, and quantities.
6. **Generic Chatbot / Fragmented AI UI:**
   - *Finding:* `AgentControlCentrePage` and `DecisionLedgerPage` were separate technical AI pages, and `processVoiceCommand` only handled basic artisan intents without full ERP-aware administrator queries.
   - *Fix:* Build a practical ERP-aware **Operational Assistant** (`POST /api/assistant/query`) backed by real authorized MongoDB queries, and integrate explainable decision cards directly into business pages.

## 3. UI/UX, Navigation & Branding Issues Identified
- **Hackathon / Competition Clutter:** Public navbar, footer, landing page, and sidebar contained `/demo-command-center`, `/judges-view`, `/admin/benchmarks`, and hackathon-specific terminology.
  - *Action:* Remove all hackathon/judges/competition routes and labels from public & admin UI. Move benchmarking to an internal CLI script writing to `docs/BENCHMARK_RESULTS.md`.
- **Sidebar Proliferation:** Admin sidebar had 33 items mixing "Legacy AI", "AI 2.0 Innovations", and "Hackathon" sections.
  - *Action:* Consolidate into clean business-oriented groups (`Overview`, `Sales`, `Supply Chain`, `Manufacturing`, `Workforce`, `Sustainability`, `Management`) and integrate AI intelligence (Feasibility, Self-Healing Recovery, What-If Simulation, Fairness Comparison, Explainability) directly inside those operational pages.
- **Action Centre & Urgency Ranking:** Dashboard showed passive KPIs without an urgency-ranked Action Centre with direct deep-linked action buttons.
  - *Action:* Add dedicated `Action Centre` (`/admin/action-centre`) and actionable alerts on `Dashboard`.

## 4. Security & Reliability Findings
- **Input Sanitization & Auth:** JWT + bcrypt + NoSQL `$`/`.` key stripping + rate limiting + Helmet + restricted CORS are active.
- **Additional Hardening Needed:**
  - Prevent duplicate approvals/payments via atomic status preconditions (`findOneAndUpdate` with status check).
  - Ensure `GET /api/passports/verify/:passportId` never exposes internal costs, customer PII, or unconsented artisan names, and does not claim official certification unless `certificationVerified === true`.
  - Ensure `Orders` & `Quality` prevent non-authorized role access to internal cost/margin fields (`customer` role should not see internal manufacturing cost/profit).

## 5. Static / Placeholder Check
- No `Math.random()` fabricated predictions or fake bounding boxes exist in production handlers; `vision_service.py` explicitly labels OpenCV structural checks as `demonstration_opencv_heuristic`.
- Ensure all dashboard charts (Gantt, Pareto, Cash Flow, Funnel, Network) compute directly from MongoDB records or clearly labelled isolated SimPy runs.

## Follow-up audit and verification

1. **Local test setup.** MongoDB was installed but no Windows service or listener on 27017 was present. The common default data directories checked were absent. The default test command now launches a temporary MongoDB instance and uses an isolated database name. An explicit MONGO_TEST_URI may point to a disposable test server.
2. **Authorization.** Public registration can no longer create administrators. The outgoing AI credential is limited to FastAPI, Socket.IO rooms derive from the authenticated user, and quality submissions are checked against the tenant and artisan assignment. Invalid image signatures are rejected, and unexpected 5xx errors are redacted.
3. **Inspection reporting.** Missing images and an offline AI service require human review. The optional YOLO branch must run a prediction before claiming a model result. No trained weights were available for end-to-end verification.
4. **Verified.** Root npm test passed 15 tests. The Python virtual environment's python -m pytest tests -q passed 9 tests with 20 dependency warnings from LangSmith and native bindings. The frontend build succeeded. Local HTTP smoke checks verified authenticated backend-to-AI health, benchmark execution, CORS preflight, and unavailable-AI fallback. The live FastAPI public health returned 200 and rejected an invalid key with 401.
5. **Production blockers.** The deployed frontend and backend domains and private Vercel settings were unavailable for verification. Configure the shared rotated key, production MongoDB URI, signing secret, frontend origin and frontend API URL before deployment. Tracked MongoDB backup files require review before publishing. npm audit --omit=dev reported 5 moderate backend advisories and 4 high plus 1 moderate frontend advisories. Socket.IO transport, React Router, scheduler, UUID and related transitive updates require compatibility review. Durable hosted uploads, real-time delivery and scheduling require appropriate Vercel-compatible services.

See [Vercel deployment](docs/VERCEL_DEPLOYMENT.md) for project settings and rollout checks.
