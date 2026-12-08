# Deploy GramaForge AI on Vercel

Use three existing Vercel projects connected to this repository. Configure the variables in Settings → Environment Variables for Production before deploying. Use a separate set of values for Preview if you deploy previews. Keep server secrets out of frontend variables and Git.

| Project and root | Environment variable | Value |
| --- | --- | --- |
| FastAPI, ai-service | AI_SERVICE_API_KEY | New shared key, type Secret |
| Express, backend | AI_SERVICE_URL | https://ai-service-mu-gules.vercel.app |
| Express, backend | AI_SERVICE_API_KEY | Same new shared key, type Secret |
| Express, backend | MONGO_URI | Existing production MongoDB connection string with database name, type Secret |
| Express, backend | JWT_SECRET | Existing strong production signing secret of at least 32 characters, type Secret |
| Express, backend | CLIENT_URL | Actual HTTPS frontend origin, no trailing slash or path |
| Vite, frontend | VITE_API_URL | Actual HTTPS backend origin followed by /api |
| Vite, frontend | VITE_SOCKET_URL | Optional dedicated Socket.IO server URL, if one is hosted separately |

Use the FastAPI, Express, and Vite framework presets respectively. Vite uses npm run build and outputs dist. Enable access to source files outside the root directory for the Express and Vite projects if their install needs the existing file:.. package link. Preserve the existing MongoDB database. Supply credentials only in Vercel. New quality and repair photographs on Vercel are stored with the MongoDB quality report and served through authenticated API routes. The Vercel upload limit is 3 MiB per image to allow for base64 encoding on the AI request. Existing local upload links retain their existing paths.

## Deployment and verification

Run the local browser smoke test with `npm --prefix frontend test -- --with-local-ai`.
Set `CHROME_PATH` to the Chrome executable, `PYTHON_PATH` to the AI virtual
environment's Python executable, and `MONGOD_PATH` if MongoDB is outside PATH.
The test builds the frontend with a local API URL and starts disposable local
services. It signs in to all five workspaces using local demo fixtures and
checks route rendering, authorization, and selected form submissions.

1. Copy the new production key value from the ignored .env.ai-rotation file into the two Vercel Secret variables. Keep the value out of shell output and the frontend. The local backend and AI service have a separate matching key.
2. After approving the code and Git push, deploy FastAPI and Express from the same revision close together. The backend may use fallback while the shared key changes. Then deploy the Vite frontend with its production API URL.
3. Open /health on the AI service and confirm HTTP 200. Send GET /ai/health with a deliberately invalid X-AI-Service-Key and expect HTTP 401. A missing server-side key leaves /health public and causes protected requests to return HTTP 503.
4. Open /api/health on the deployed backend. Confirm mongodb is connected and aiService shows online and authenticated as true. Online alone confirms public reachability. Authenticated confirms the shared key.
5. Exercise a protected AI operation. A valid benchmark smoke request is POST /ai/benchmarks/run with Content-Type application/json and body {"scenarios":[]}. Supply the key directly through your API client secret storage. A backend operation that reports serviceSource should show python_ai_microservice when the Python call succeeds and backend_deterministic_fallback when its fallback runs.
6. Open the deployed frontend, sign in and check that the browser sends /api/auth/login and /api/auth/me requests to the backend domain. Refresh a direct route such as /login to verify SPA routing.

Vercel Functions do not provide a persistent Socket.IO server, in-process scheduler, or durable local uploads. The local startup command continues to run its scheduler and Socket.IO instance. Hosted real-time and scheduled workflows require dedicated services.

- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Express on Vercel](https://vercel.com/docs/frameworks/backend/express)
- [FastAPI on Vercel](https://vercel.com/docs/frameworks/backend/fastapi)
- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)


After changing the JWT signing secret, users must sign in again. Public registration is limited to customer, artisan, and supplier accounts. A super admin can assign a cluster administrator role through the protected user management API.

Review the tracked database backup files and remove any sensitive snapshots from the repository and relevant history before publishing. Keep a separate secure backup. Review production dependency advisories and confirm account seeds are excluded from the production database.
