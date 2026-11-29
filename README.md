# Nexora

Nexora is a premium AI-powered career intelligence and job-readiness platform for students.

## Run locally

### Frontend
```powershell
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

### Backend
```powershell
cd server
npm install
npm run dev
```

From the repository root, copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`. Set `DATABASE_URL` in the backend environment to a PostgreSQL connection string, then add a unique `JWT_SECRET` (generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`). Keep `GEMINI_API_KEY` and database credentials only in `server/.env`; the client environment file is for the public API URL only. The `.env` files are ignored by Git and should never be committed.

The backend uses PostgreSQL as the source of truth for accounts and application data, including profiles, CareerDNA data, careers, roadmaps, projects, assessments, interviews, resumes, portfolios, evidence, notifications and admin records. The schema and seed data are initialized by `npm run db:migrate` and verified before the API listens. Use a disposable local/test database for development; do not point automated tests at production.

A legacy optional MongoDB connection is not used for application persistence. Demo AI responses are labelled and are not represented as live Gemini output or employment predictions.

## AI features and Gemini configuration

The backend calls Gemini's REST GenerateContent API using the server-only `GEMINI_API_KEY`; it does not include the Google SDK. `AI_PROVIDER=gemini` requires the key at startup, `auto` uses Gemini when a key is set, and `demo` deliberately disables provider calls. The configured model is `gemini-4-hydrogen`. Keep the key only in backend environment variables and never expose it through frontend build variables.

The shared AI service powers CareerDNA analysis, career recommendations and comparisons, CareerTwin analysis, skill-gap and HireReady advice, roadmap generation, project recommendations and mentor assistance, resume analysis, interview questions and feedback, and Career Copilot. Authenticated requests are grounded in the current student's saved profile and relevant career, skill, roadmap, assessment, interview, project or resume data. Important reports are persisted per user; generated roadmap tasks, interview sessions and feedback, and resume analysis use their existing database records. AI-generated guidance is advisory and does not create unsupported achievements or readiness scores. Uploaded or user-provided text is treated as untrusted input.

AI responses identify their mode as `ai`, `demo`, or `demo-fallback`. Provider errors, timeouts, malformed responses, or invalid generated content produce a labelled demo fallback rather than a false claim of successful Gemini output. AI routes are rate-limited (30 requests per 15 minutes); Gemini requests time out after 15 seconds. The provider integration and feature endpoints are covered by controlled fetch mocks and isolated API tests. No live Gemini request is performed by the test suite, so configure a valid key and make a real request to verify your own account, quota, network access, and selected model.

## Scripts
- `client/npm run build` — production frontend build
- `client/npm run dev` — frontend development server
- `server/npm run dev` — backend development server
- `server/npm run db:migrate` — initialize/additive database migrations
- `server/npm run db:check` — verify the database schema and integrity
- `server/npm run db:backup` — create a PostgreSQL JSON backup in `server/backups` (or `BACKUP_DIR`)
- `server/npm run db:restore -- <backup-file>` — replace the target database with a JSON backup; stop the server first
- `server/npm run db:import-sqlite -- <sqlite-file>` — one-time import of an existing SQLite database
- `server/npm test` — run backend API, AI provider, persistence and security tests
- `server/npm run db:bootstrap-admin` — securely set the configured admin role and password

## Production deployment (Vercel + Render)

The checked-in deployment setup uses Vercel for the static React/Vite frontend and Render for the Express API, with PostgreSQL (Neon) persistence. No Render disk is required. The blueprint is in [`render.yaml`](./render.yaml), the Vercel SPA fallback is in [`client/vercel.json`](./client/vercel.json), and the frontend API URL example is in [`client/.env.example`](./client/.env.example).

The API uses a PostgreSQL pool and requires `DATABASE_URL` with TLS for Neon. Resume originals are stored in PostgreSQL; temporary upload files use `/tmp`. Backups written to the Render service filesystem are ephemeral and must be copied to durable, access-controlled storage.

### 1. Deploy the backend to Render

1. Push the repository to a Git provider and create a Render Blueprint from it, or create a Node web service with **Root Directory** `server`.
2. The blueprint installs with `npm ci`, runs `npm run db:migrate && npm start`, and checks `/api/health`. No persistent disk is required.
3. Configure the Render service environment variables:

   | Variable | Production value |
   | --- | --- |
   | `NODE_ENV` | `production` (set by the blueprint) |
   | `JWT_SECRET` | Generated by Render; never reuse a local value |
   | `DATABASE_URL` | Neon PostgreSQL connection string |
   | `GEMINI_API_KEY` | Server-side secret from Google AI Studio |
   | `UPLOAD_TEMP_DIR` | `/tmp/nexora-uploads` |
   | `CLIENT_URL` | Exact HTTPS Vercel origin, e.g. `https://nexora.example.com`; comma-separate any other exact HTTPS origins |
   | `AI_PROVIDER` | `gemini` (the blueprint requires the secret and fails startup if it is missing) |
   | `GEMINI_MODEL` | `gemini-4-hydrogen` ([Google model list](https://ai.google.dev/gemini-api/docs/models)) |
   | `RESET_DEMO_ENABLED` | `false` |

   The production server refuses to start without a 32-character JWT secret, `DATABASE_URL`, a valid HTTPS frontend origin, and valid AI configuration. Do not set `VITE_GEMINI_API_KEY`, `VITE_JWT_SECRET`, or any other secret on Vercel. `VITE_` variables are embedded in public frontend assets.

   Production startup requires `CLIENT_URL`, so set the final Vercel origin before the first Render start. If Vercel has not assigned it yet, create/deploy the Vercel project first to obtain the origin; its API actions will not work until `VITE_API_URL` is configured in the next section.
5. After the first successful deploy, set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` (at least 12 characters) for the one-time bootstrap, then open the Render Shell in the `server` root and run `npm run db:bootstrap-admin`. Remove the `ADMIN_PASSWORD` environment variable afterward. Public registration creates student accounts only. The built-in `demo@nexora.ai` / `password123` demo login is disabled in production.

### 2. Deploy the frontend to Vercel

1. Import the same repository into Vercel and set **Root Directory** to `client`.
2. Use `npm ci` for install, `npm run build` for build, and `dist` for output. `client/vercel.json` routes client-side paths back to the SPA entry point.
3. Add `VITE_API_URL=https://<your-render-service>.onrender.com/api` to Vercel's Production environment variables. Do not add a trailing slash. This is a public URL, not a credential.
4. Redeploy after setting the variable. Add the final Vercel or custom domain to Render's `CLIENT_URL` as an exact origin (scheme + host, no path or trailing slash). Include additional preview origins explicitly if you intend to use them; wildcard CORS is not enabled.
5. If using a custom domain, configure it in Vercel and update Render's `CLIENT_URL` to that HTTPS origin. Vercel and Render terminate TLS; use HTTPS URLs for both frontend and API.

### Authentication, uploads, backups, and restoration

- The existing client sends short-lived bearer tokens in the `Authorization` header and stores them in local/session storage; it does not use cross-origin cookies. CORS permits only configured origins, and production disables the localhost development origins. Keep both deployed URLs on HTTPS.
- Resume uploads are signature-checked, parsed from a private temporary directory, then retained as PostgreSQL `BYTEA` data until the authenticated user deletes them. Downloads and deletion are owner-checked API operations; files are never served from a public static directory. The extracted resume text and analysis are also saved in PostgreSQL. Project evidence currently persists as user-owned metadata/URLs; binary project attachments are not implemented.
- `npm run db:backup` creates a JSON backup, including retained resume bytes. The command is manual; copy backups off Render to encrypted, access-controlled storage because service-local files are ephemeral.
- To restore, stop the API, verify the backup and destination, then run `npm run db:restore -- <backup-file.json>` from `server/`. Restore replaces the target database. Restart and verify `/api/health` and authorized data access.
- The schema initializer uses idempotent PostgreSQL DDL and seeds. Render runs `db:migrate` immediately before app startup; keep an off-site backup before schema upgrades and run `npm run db:check` for manual verification.

### Post-deployment verification checklist

- [ ] Render deploy succeeds and `/api/health` returns HTTP 200 with `ok: true`.
- [ ] Restart/redeploy the backend and confirm users, profiles and application data remain.
- [ ] Register a new account, sign in, sign out, then verify the revoked token no longer works.
- [ ] Verify the production demo credentials are rejected and public registration cannot create an admin.
- [ ] From the deployed frontend, verify profile, roadmap, projects, assessments, interview, portfolio and notification reads/writes work.
- [ ] Upload a valid resume; confirm analysis succeeds, the private file appears in Saved original resumes, and download/delete work.
- [ ] Restart/redeploy and confirm the saved resume is still listed and downloadable; confirm deleting it removes it from the list.
- [ ] In staging, trigger an AI request and verify it reports `demo` mode. After configuring Gemini, verify `ai` mode and check provider quota/model access without logging the key.
- [ ] Verify an unlisted origin is rejected by CORS and both public sites use HTTPS.
- [ ] Create a database backup, copy it off the Render volume, and perform a restore test against a separate/staging service.
- [ ] Review Render/Vercel logs for startup errors, CORS errors, rate-limit behavior and failed AI calls. Never paste secrets into logs or issue reports.

## Security setup

- Set `JWT_SECRET` to a unique random value of at least 32 characters before starting the server.
- Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD`, then run `npm run db:bootstrap-admin` from `server/`. Public registration always creates a student account.
- Access tokens expire after 15 minutes and can be revoked through logout or logout-all.
- Password reset tokens expire after 30 minutes and are single use. Email delivery is not integrated. Set `RESET_DEMO_ENABLED=true` only for local non-production demos; production startup rejects this setting.
- Configure `CLIENT_URL` as a comma-separated allowlist of exact frontend origins.
- Never place `GEMINI_API_KEY` or `JWT_SECRET` in client code or build variables.
- Resume uploads are limited to 5 MB and validated by MIME type and file signature. Temporary upload copies are removed after processing; originals persist in PostgreSQL until the owner deletes them.
- Original uploads are never served publicly; downloads require an authenticated request for the owning account.
- This project is suitable for local/MVP hardening, but it is not claimed as production-secure until HTTPS, secret-manager integration, SMTP delivery, refresh-token rotation, malware scanning, and external security testing are deployed.

## Security checklist

- [ ] Production secret manager stores `JWT_SECRET`, database credentials and provider API keys.
- [ ] HTTPS/TLS terminates at a trusted reverse proxy.
- [ ] SMTP provider delivers and logs password-reset requests safely.
- [ ] Short-lived access sessions and refresh-token rotation are used behind HTTPS.
- [ ] Admin accounts are bootstrapped through the protected admin script and reviewed.
- [ ] Uploaded files are malware-scanned before long-term storage.
- [ ] CORS allowlist, CSP and cookie/security policies are reviewed for the deployed domain.
- [ ] Dependency and container vulnerability scans are automated in CI.
- [ ] External penetration testing covers authentication, authorization and uploads.

## Automated testing

From `server/`:

```powershell
npm test
npm run test:vitest
npm run test:watch
npm run db:check
```

Backend tests use an isolated in-memory PostgreSQL-compatible `pg-mem` database, Vitest and Supertest. They do not connect to the configured Neon database.

From `client/`:

```powershell
npm test
npm run test:watch
npm run build
npm run lint
```

Frontend tests cover rendered workflow entry points, authentication and password-reset behavior, authenticated dashboard data, evidence-insufficient readiness, saved CareerDNA reflections, Gemini-mode AI labeling, mobile navigation focus, resume selection, and portfolio project creation.

## UI responsiveness and accessibility

The authenticated sidebar becomes a keyboard-operable drawer below tablet widths; it supports Escape, focus return, and body-scroll locking. The interface includes visible focus styles, labeled controls, live error/status messages, reduced-motion handling, and responsive charts. Charts load as a separate chunk, so the public landing page and core app do not need to load the charting library until a chart is rendered. The current interface supports the existing dark theme only; a light theme is not implemented.

## Live student data and readiness

Authenticated student screens load account-owned data through the shared frontend data provider. It uses `/api/profile`, `/api/twin`, `/api/readiness`, `/api/roadmap`, `/api/projects`, `/api/assessments/history`, `/api/interviews`, `/api/portfolio`, and `/api/notifications`; related screens refresh those resources after successful changes. A `401` clears the local access token and returns the user to authentication.

Readiness categories are measured from persisted activity: technical readiness is verified target-role skills divided by target-role skills; project readiness is submitted projects divided by saved projects; communication is completed interviews divided by saved interview sessions; career preparation measures three saved milestones (resume analysis, portfolio introduction, and at least one portfolio project) and is unavailable until one is recorded; roadmap progress is completed tasks divided by saved tasks; and target alignment is target-role skills with any saved evidence divided by target-role skills. The aggregate is the average of available categories and is withheld until at least three categories and three evidence/activity items are available. That threshold counts saved evidence records, assessment attempts, submitted projects, and completed interviews. An unavailable category is not treated as zero, and an assessment average is displayed separately rather than added as another category. The score is a preparation summary, not an employment prediction. CareerTwin current skill levels map `CLAIMED`, `SUPPORTED`, and `VERIFIED` evidence to 25, 60, and 100 respectively, while curated role-catalogue guidance is explicitly labeled illustrative.

CareerDNA preferences and resume-analysis results are account workflows; CareerDNA's reflection is derived from the user's saved responses and is not a scientific personality assessment. Public landing-page preview figures remain illustrative and are labeled sample-only; curated career catalogue suggestions are also not individualized fit scores.

## Demo account
- Email: `demo@nexora.ai`
- Password: `password123`

This account is provisioned only when used in non-production mode; production rejects these demo credentials. Demo access is separate from **Create account**. New users should select **Create account** on the sign-in page; their details are stored in the account database above.

## Stack
- React, Vite, Recharts, Lucide React
- Express, PostgreSQL (`pg`), JWT, bcrypt, Helmet, rate limiting
- Gemini REST API integration; legacy optional MongoDB/Mongoose code is not used for app persistence
Working Project Drive link 
https://drive.google.com/file/d/1KGpEVpVYnENJwk534PS0g-Wz95Tc5RW0/view?usp=sharing
Online vercel link
nexora-neon-five.vercel.app