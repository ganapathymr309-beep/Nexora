# Nexora Final Project Audit

**Audit date:** 2026-11-28  
**Status at time of audit:** Core student workflows were implemented and locally verified. Automated checks passed. The app was prepared for deployment, but was **not deployed** and was **not certified production-secure**.

> Historical snapshot: this report describes the pre-PostgreSQL SQLite state and its deployment status on 2026-11-28. The backend has since migrated to PostgreSQL; use the current setup in [README.md](README.md) for database and deployment instructions. The workflow findings below remain historical, not a current hosted-service verification.

## Scope and verification approach

The audit covered the React/Vite frontend, Express API routes, authentication and authorization, SQLite schema/repository, AI provider service, upload handling, test scripts, environment configuration, and Render/Vercel deployment files. API and browser tests used isolated test data; the browser walkthrough used a temporary SQLite database and a demo AI provider, not the development account database.

The end-to-end walkthrough registered and logged in a test student; edited profile settings; completed CareerDNA; generated and compared career recommendations; selected a target role; refreshed CareerTwin; generated and completed roadmap tasks; started a project and submitted URL evidence; scored an assessment; completed a mock interview; uploaded and analyzed a PDF resume; saved a portfolio project and changed its visibility; ran HireReady and skill-gap analyses; used Career Copilot; marked a notification read; logged out and back in; and verified saved records after restarting the API process. A student was denied access to the Admin page. The manual walkthrough was local, not against a deployed service.

## Architecture

- **Frontend:** React 19 and Vite 8 single-page application. Feature pages and routing are in [`client/src/App.jsx`](client/src/App.jsx); shared authenticated API and file-download behavior is in [`client/src/services/api.js`](client/src/services/api.js); cached student data is provided by [`client/src/services/StudentDataContext.jsx`](client/src/services/StudentDataContext.jsx).
- **Backend:** Express 5 API in [`server/src/index.js`](server/src/index.js). Authenticated requests use short-lived HS256 bearer tokens with issuer/audience checks and a persisted session ID (`jti`).
- **Persistence:** SQLite via `better-sqlite3`, with foreign keys, indexes, additive initialization/migrations, and repository operations in [`server/src/database.js`](server/src/database.js) and [`server/src/repository.js`](server/src/repository.js).
- **AI:** Modular Gemini GenerateContent service in [`server/src/ai.js`](server/src/ai.js). It validates structured responses, times out provider calls, and labels deterministic fallback results.
- **Hosting configuration:** Vercel SPA routing in [`client/vercel.json`](client/vercel.json); Render service, startup migration, health check, and persistent disk in [`render.yaml`](render.yaml). Instructions are in [`README.md`](README.md).

## Workflow audit

| Workflow | Verification | Result |
|---|---|---|
| Registration, login, duplicate/invalid credentials | Backend API tests; isolated browser registration and login | Passed |
| Student profile | API tests; browser edit/save and dashboard refresh | Passed |
| CareerDNA | API persistence tests; browser submission and saved response after login | Passed |
| Career discovery, recommendations, comparison, target career | API tests; browser-generated demo recommendations/comparison and saved target | Passed |
| CareerTwin and skill gaps | API tests; browser refresh and analysis | Passed |
| Roadmap generation and completion | API tests; browser generation and task completion | Passed |
| Projects and evidence | API tests; browser project start and saved project submission | Passed after audit fix |
| Assessments and scoring | API answer-key/scoring tests; browser assessment scored 100% for correct test answers | Passed |
| Mock interviews and feedback | API tests; browser-generated question, submitted answer, and feedback | Passed |
| Resume upload and analysis | API validation/ownership tests; browser uploaded a valid test PDF and saw keyword-coverage analysis | Passed |
| Resume privacy and persistence | Owner-scoped API tests; browser reloaded the saved original after API restart | Passed |
| Portfolio and privacy | API public/private tests; browser saved a project, introduction, and public setting | Passed |
| HireReady and AI Career Copilot | Controlled AI/API tests; browser demo analyses and Copilot response | Passed in demo mode |
| Notifications | API persistence tests; browser marked a notification read | Passed |
| Logout, login again, restart persistence | API logout/revocation tests; browser logout/login and verified saved data after API restart | Passed on isolated SQLite |
| Admin | Stored-admin API tests; browser student received an authorization denial | Passed |
| Student data ownership | Owner-scoped API tests for student data and private files | Passed in tested routes |
| Responsive navigation | Frontend test and browser at 360 CSS px: menu opened, Escape restored focus, no horizontal overflow | Passed for this viewport |
| Accessibility | Labeled controls, keyboard-operable tested flows, visible/focus handling in covered components | Partial; see limitations |
| API errors and invalid input | API validation, AI failure, unauthorized, and rate-limit tests | Passed in tested cases |
| Database migrations and integrity | Fresh isolated database migration and `db:check`; SQLite integrity reported `ok` | Passed |
| Production configuration | Production-mode health/CORS smoke test and missing-secret fail-fast check | Passed; no live provider call |

Career catalogue fit labels are explicitly illustrative. Resume scoring is literal keyword coverage for the selected role, not a general resume-quality or employment score. Readiness is withheld when the saved activity/evidence threshold is not met; it is not an employment prediction.

## Audit fixes made

1. **Project evidence UI:** The project page could verify GitHub metadata but did not call the project-submission endpoint, so project progress could remain incomplete. Added a distinct “Submit project evidence” action that stores the URL against the started project and refreshes project, CareerTwin, and readiness data. Verification of a public GitHub repository remains a separate action.
2. **Repository boundary:** Moved health checks, CareerDNA reads, and career selection writes behind repository methods. API routes no longer execute SQLite statements directly.
3. **Read-only readiness:** `GET /api/readiness` previously inserted a `skill_gap_reports` row on every read. It now calculates without writing; generated skill-gap analyses are persisted through the repository. Added a regression assertion.
4. Added a frontend regression test for project evidence submission.

## Test and validation results

- **Backend:** `npm test` from `server/` — 50 Vitest tests passed across 2 test files; persistence and security scripts passed.
- **Frontend:** `npm test` from `client/` — 13 tests passed.
- **Lint:** `npm run lint` from `client/` — passed without warnings.
- **Production frontend build:** `npm run build` from `client/` — passed.
- **Backend syntax:** `node --check` over backend source files — passed. No backend lint script is configured.
- **Database:** `npm run db:migrate` and `npm run db:check` on a fresh isolated database — passed; integrity `ok`.
- **Production smoke:** Final source started in production mode with isolated storage; `/api/health` returned healthy, the configured HTTPS CORS origin was allowed, localhost CORS was rejected, Gemini configuration was recognized without making a provider request, and missing `JWT_SECRET` failed startup explicitly.
- **Manual browser walkthrough:** Completed on isolated local services with `AI_PROVIDER=demo`. The PDF was a temporary test fixture. The test database, upload directory, and fixture were removed after the walkthrough.
- **Backup/restore:** An isolated Phase 7 round-trip with a stored resume BLOB verified the restored bytes.

The automated test suite does not make live Gemini requests. The browser test used deterministic demo responses, not Gemini.

## Database status

SQLite is the single persistent source of truth for the configured deployment. Fresh initialization and migrations are repeatable and additive; this audit found no migration that drops existing application data. Migration records currently include `001_initial_nexora_persistence`, `002_ai_reports_and_interview_mode`, and `003_private_resume_uploads`. Initialization and guarded column additions live in `server/src/database.js`; `server/scripts/migrate.js` invokes that initializer.

The isolated schema check found these tables:

`users`, `student_profiles`, `careers`, `skills`, `career_skills`, `career_recommendations`, `career_dna`, `ai_reports`, `roadmaps`, `roadmap_tasks`, `career_evidence`, `skill_gap_reports`, `projects`, `project_submissions`, `assessments`, `assessment_attempts`, `interview_sessions`, `interview_feedback`, `resumes`, `resume_uploads`, `portfolios`, `portfolio_items`, `notifications`, `admin_audit_logs`, `auth_sessions`, `password_reset_tokens`, and `migrations`.

The application is suitable for the configured single Render instance with a persistent disk. Do not mount the SQLite/WAL database across multiple instances or scale the API horizontally; use a managed relational database and private object storage before that change.

## Security review

The inspected and tested paths use server-side role checks, stored session revocation, per-user repository queries, owner-checked resume downloads/deletions, privacy checks for public portfolios, input bounds on key write routes, authentication/AI/upload rate limiters, security headers, exact production CORS origins, and a production JWT-secret requirement. Assessment answers are scored server-side, and user-facing AI content is advisory and labeled by provider mode.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|

No confirmed unresolved exploitable vulnerability was identified in the tested scope. This is a project audit, not an independent penetration test or production security certification.

Security limitations remain: password-reset email delivery is not integrated; reset tokens are exposed only in the explicitly enabled local demo flow; there is no refresh-token rotation or malware scanning; DOCX validation checks the ZIP signature and upload-size limit but does not perform malware scanning or comprehensive decompression-bomb screening; browser bearer tokens use local/session storage; and rate limiting uses the per-process default store. Review these before handling sensitive production traffic.

## AI integration status

The feature service supports CareerDNA, career recommendations/comparison, CareerTwin, skill-gap analysis, roadmap generation, project recommendations/mentor, resume analysis, interview questions/feedback, HireReady, and Copilot. The configured model ID is `gemini-4-hydrogen`; structured-response validation, provider failure, malformed output, timeouts, and demo fallbacks have controlled tests. Only server-side configuration supplies `GEMINI_API_KEY`.

The audited browser session used `AI_PROVIDER=demo`. A production-shaped startup check used a placeholder-format key solely to verify configuration and health; it did **not** make a live Gemini request. A real key, quota, network access, and model availability remain to be verified by the operator.

## Remaining bugs and known limitations

- No confirmed blocking bug remains from the audited workflows. Project evidence submission and readiness-read side effects were fixed above.
- Project evidence is persisted as metadata/URLs; binary project attachments are not implemented. Resume originals are retained privately in SQLite until the owner deletes them; backups may retain deleted files until backup retention expires.
- Copilot responses are stored as individual AI reports, but the chat conversation is not restored as a message history in the UI.
- Password reset has no email sender. Backup creation is manual and must be copied to encrypted off-disk storage.
- The generic API limiter is 300 requests per IP per 15 minutes; auth, AI, and uploads have separate limits. Repeated full-page reloads during this audit reached the configured limit and returned HTTP 429. Typical SPA navigation uses fewer requests, but shared-IP production traffic should be monitored and the threshold tuned for expected student usage.
- The manual GitHub metadata lookup was not run against GitHub during this audit; project URL submission itself was tested. No deployed cross-device browser test was possible because no deployment exists.
- Contrast was not measured with an automated tool and no external screen-reader audit was performed. Responsive behavior was checked at one narrow viewport, not every device/browser combination.

## Environment variables

### Backend

Use `server/.env.example` as the backend template and `client/.env.example` as the frontend template. Keep API keys and credentials in `server/.env` locally and in the host’s secret/environment settings in deployment.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` locally; `production` on Render |
| `JWT_SECRET` | Required signing secret, at least 32 characters |
| `PORT` | API listening port; Render injects this |
| `CLIENT_URL` | Exact allowed frontend origin(s); HTTPS origins in production |
| `ACCOUNTS_DB_PATH` | SQLite file path; use persistent storage in production |
| `UPLOAD_TEMP_DIR` | Private temporary upload directory |
| `BACKUP_DIR` | Backup destination |
| `AI_PROVIDER` | `auto`, `gemini`, or `demo` |
| `GEMINI_API_KEY` | Server-only Gemini credential |
| `GEMINI_MODEL` | Model ID; default `gemini-4-hydrogen` |
| `RESET_DEMO_ENABLED` | Local-only demo reset-token exposure; keep `false` in production |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Temporary bootstrap inputs for `db:bootstrap-admin`; remove the password afterward |

### Frontend

`VITE_API_URL` is the public API base URL. Use `/api` locally (the Vite development proxy forwards it to the backend), or `https://<render-service>.onrender.com/api` when deploying. Do not put credentials or API keys in `VITE_` variables.

## Run locally

1. Install dependencies with `npm ci` in both `server/` and `client/`.
2. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`; generate a unique `JWT_SECRET` with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
3. In `server/`, run `npm run db:migrate`, then `npm run dev`.
4. In `client/`, run `npm run dev`; open `http://localhost:5173`.
5. To use real Gemini, set `AI_PROVIDER=gemini` and a valid `GEMINI_API_KEY` in the backend environment. Without a key, use clearly labeled demo output.

## Deploy, backup, and restore

Deployment is prepared, not completed:

1. Deploy the backend using [`render.yaml`](render.yaml) with the persistent disk mounted at `/var/data`, `ACCOUNTS_DB_PATH=/var/data/accounts.sqlite`, and `UPLOAD_TEMP_DIR=/tmp/nexora-uploads`. Staging is configured for labelled demo AI responses and does not require a Gemini key.
2. Configure the backend variables in Render. Set `CLIENT_URL` to the exact HTTPS Vercel origin before the first production startup. Add a Gemini secret and switch `AI_PROVIDER` to `gemini` only when enabling live AI later.
3. Deploy the frontend from the `client/` root on Vercel with `npm ci`, `npm run build`, output `dist`, and `VITE_API_URL=https://<render-service>.onrender.com/api`.
4. Bootstrap an admin from the Render Shell with temporary `ADMIN_EMAIL` and `ADMIN_PASSWORD` by running `npm run db:bootstrap-admin` from the backend root; then remove the password variable.
5. Use the README post-deployment checklist. Verify HTTPS, health, CORS, registration/login/logout, uploads, AI mode, restart persistence, and backup restoration. No hosted deployment was performed during this audit.

From `server/`, run `npm run db:backup` to create a consistent backup in `BACKUP_DIR` (default `server/backups`). Copy it off the persistent disk to encrypted, access-controlled storage. For restore, stop the API, verify the destination and backup, then run `npm run db:restore -- <backup-file>` from `server/`; restore replaces the target database. Restart and verify `/api/health`, user data, and an authorized resume download. Backups include resume BLOBs and can retain deleted files until backup retention expires.

