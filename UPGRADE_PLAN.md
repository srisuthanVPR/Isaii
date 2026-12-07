# GramaForge AI upgrade plan

| Area and existing state | Files | Improvement and verification |
| --- | --- | --- |
| Inventory movements mix conditional updates and document saves | backend/services/inventoryService.js | Make concurrent receipts atomic and protect order reservations. Exercise receipts and deductions in isolated tests. |
| Backend suite seeds and drops its configured database | backend/tests/erp.test.js, backend/config/db.js | Force a unique database for each run. Verify with the local test suite. |
| Order feasibility, procurement and stage planning exist in source | backend/controllers/orderController.js, backend/services/feasibilityService.js | Verify the 1,000-garment lifecycle and confirm shortage-to-receipt transitions. |
| Recovery, collaboration and simulation are partially integrated | backend/controllers, ai-service/services, frontend/src/pages/admin | Verify approval and execution against live commitments on isolated records. |
| Payroll, quality, circular manufacturing and passports exist in source | backend/routes, backend/models | Verify duplicate protection, rework, and public traceability. |
| Offline and Tamil voice are partially integrated | frontend/src/hooks/useOfflineSync.js, backend/controllers/agentSyncController.js | Verify per-user storage, production updates and reconnect conflicts. |
| Operational UI exists and competition routes are absent from active navigation | frontend/src/App.jsx, frontend/src/pages | Verify navigation and responsive behavior. |

Agent reporting and tenant scope use the existing Python rules, Express controller and models, and agent UI. Verification consists of the Python suite, backend suite and production build. Recovery ranking and benchmark changes use the existing self-healing service and benchmark runner. Verify both with the measured seven-scenario run.
