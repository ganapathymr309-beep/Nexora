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

From the repository root, copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`. Put `GEMINI_API_KEY` and other credentials only in `server/.env`; the client environment file is for the public API URL only. Generate a local signing secret with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` and put the result in `JWT_SECRET`. The `.env` files are ignored by Git and should never be committed. Real account registration and login work locally using a SQLite account database stored at `server/data/accounts.sqlite` by default. Accounts and bcrypt password hashes persist across server restarts. Set `ACCOUNTS_DB_PATH` to choose another location.

Nexora uses one SQLite database as the permanent source of truth for accounts and application data, including profiles, CareerDNA data, careers, roadmaps, projects, assessments, interviews, resumes, portfolios, evidence, notifications and admin records. The database is initialized automatically on server startup and existing data is preserved.

SQLite is the application's only persistent database. A legacy optional MongoDB connection is not required for application functionality. The application includes clearly labelled demo career guidance; it does not claim that demo AI analysis or employment outcomes are real.

## AI features and Gemini configuration

The backend AI provider is configurable with `AI_PROVIDER=auto|gemini|demo`. With `auto` (the default), a configured `GEMINI_API_KEY` enables Gemini; without a key, requests use labelled deterministic demo responses. `gemini` requires a valid server-side key at startup, and `demo` deliberately disables provider calls. Set `GEMINI_MODEL` to a supported GenerateContent model; the configured default is `gemini-4-hydrogen`. Keep the key only in the backend `.env` file and never expose it through frontend environment variables.

The shared AI service powers CareerDNA analysis, career recommendations and comparisons, CareerTwin analysis, skill-gap and HireReady advice, roadmap generation, project recommendations and mentor assistance, resume analysis, interview questions and feedback, and Career Copilot. Authenticated requests are grounded in the current student's saved profile and relevant career, skill, roadmap, assessment, interview, project or resume data. Important reports are persisted per user; generated roadmap tasks, interview sessions and feedback, and resume analysis use their existing database records. AI-generated guidance is advisory and does not create unsupported achievements or readiness scores. Uploaded or user-provided text is treated as untrusted input.

AI responses identify their mode as `ai`, `demo`, or `demo-fallback`. Provider errors, timeouts, malformed responses, or invalid generated content produce a labelled demo fallback rather than a false claim of successful Gemini output. AI routes are rate-limited (30 requests per 15 minutes); Gemini requests time out after 15 seconds. The provider integration and feature endpoints are covered by controlled fetch mocks and isolated API tests. No live Gemini request is performed by the test suite, so configure a valid key and make a real request to verify your own account, quota, network access, and selected model.

## Scripts
- `client/npm run build` — production frontend build
- `client/npm run dev` — frontend development server
- `server/npm run dev` — backend development server
- `server/npm run db:migrate` — initialize/additive database migrations
- `server/npm run db:check` — verify the database schema and integrity
- `server/npm run db:backup` — create a timestamped backup in `server/backups` (or `BACKUP_DIR`)
- `server/npm run db:restore -- <backup-file>` — replace the local database with a backup; stop the server first
- `server/npm test` — run backend API, AI provider, persistence and security tests
- `server/npm run db:bootstrap-admin` — securely set the configured admin role and password

## Production deployment (Vercel + Render)

The checked-in deployment setup uses Vercel for the static React/Vite frontend and one Render web service for the Express API. Render mounts a persistent disk at `/var/data`; SQLite and backup files must live there, not in the service's deploy directory. The blueprint is in [`render.yaml`](./render.yaml), the Vercel SPA fallback is in [`client/vercel.json`](./client/vercel.json), and the frontend API URL example is in [`client/.env.example`](./client/.env.example).

This SQLite arrangement is suitable for a single Render instance. Do not scale the API horizontally or attach the SQLite file to multiple app instances. SQLite WAL databases need one host with durable local storage; for multi-instance/high-availability deployment, migrate the repository layer to a managed relational database (for example PostgreSQL) and move binary uploads to private object storage before scaling.

### 1. Deploy the backend to Render

1. Push the repository to a Git provider and create a Render Blueprint from it, or create a Node web service with **Root Directory** `server`.
2. The blueprint installs with `npm ci`, runs `npm run db:migrate` immediately before `npm start` in the running service, and checks `/api/health`. Running the migration at service startup ensures it has access to the mounted persistent disk. Keep that disk mounted at `/var/data`; the database path must remain `/var/data/accounts.sqlite`.
3. Use a paid Render instance that supports persistent disks. The blueprint requests a 1 GB disk; increase it as the SQLite database and retained resume files grow. The database and same-disk backup directory share this capacity. Disk data persists through deploys/restarts but is not a backup.
4. Configure these service environment variables in Render:

   | Variable | Production value |
   | --- | --- |
   | `NODE_ENV` | `production` (set by the blueprint) |
   | `JWT_SECRET` | Generated by Render; never reuse a local value |
   | `ACCOUNTS_DB_PATH` | `/var/data/accounts.sqlite` |
   | `UPLOAD_TEMP_DIR` | `/tmp/nexora-uploads` |
   | `BACKUP_DIR` | `/var/data/backups` |
   | `CLIENT_URL` | Exact HTTPS Vercel origin, e.g. `https://nexora.example.com`; comma-separate any other exact HTTPS origins |
   | `AI_PROVIDER` | `demo` for staging; no Gemini key is required |
   | `GEMINI_MODEL` | `gemini-4-hydrogen` (supported model ID; check Google's [current model list](https://ai.google.dev/gemini-api/docs/models) before changing it) |
   | `RESET_DEMO_ENABLED` | `false` |

   The production server refuses to start without a 32-character JWT secret, an absolute SQLite path, a valid HTTPS frontend origin, and valid AI configuration. Staging uses labelled demo AI responses; when you are ready for live Gemini, add `GEMINI_API_KEY` as a Render secret and change `AI_PROVIDER` to `gemini`. Do not set `VITE_GEMINI_API_KEY`, `VITE_JWT_SECRET`, or any other secret on Vercel. `VITE_` variables are embedded in public frontend assets.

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
- Resume uploads are signature-checked, parsed from a private temporary directory, then retained as SQLite BLOBs on the mounted disk until the authenticated user deletes them. Downloads and deletion are owner-checked API operations; files are never served from a public static directory. The extracted resume text and analysis are also saved in SQLite. Deleting an original upload does not delete its extracted text/report, and off-disk backups retain their copied data until those backups expire. Existing original files deleted before this migration cannot be recovered. Project evidence currently persists as user-owned metadata/URLs; binary project attachments are not implemented.
- `npm run db:backup` creates a consistent SQLite backup in `BACKUP_DIR` (the Render volume's `/var/data/backups` in the blueprint), including retained resume files. Take scheduled backups and copy them off the Render disk to encrypted, access-controlled storage; a backup kept only on the same disk will not protect against disk loss. The current backup command is manual, not a scheduled backup service.
- To restore, stop/maintenance the API so no process is using the database, put the chosen backup on the mounted disk, then from the `server` directory run `npm run db:restore -- /var/data/backups/<backup-file>.sqlite`. Restart the service and verify `/api/health`, restored user data, and an authorized resume download. The restore script replaces the database and is intentionally destructive; verify the backup and destination first.
- Migrations use additive `CREATE TABLE IF NOT EXISTS` and guarded column additions. Render runs the idempotent `db:migrate` command on the same runtime instance immediately before each app start; keep an off-disk backup before application/schema upgrades and run `npm run db:check` after migrations when operating the service manually.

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
- Resume uploads are limited to 5 MB and validated by MIME type and file signature. Temporary upload copies are removed after processing; originals persist in SQLite until the owner deletes them.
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

Backend tests use a dedicated `server/data/vitest.sqlite` database, Vitest and Supertest. The database is deleted and recreated around tests and is never the real development database.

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
- Express, JWT, bcrypt, Helmet, rate limiting
- Optional MongoDB/Mongoose and Gemini provider integration
