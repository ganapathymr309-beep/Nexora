# Nexora Hackathon Feature Audit

**Audit date:** 2026-11-29  
**Scope:** Follow-up implementation based on the source audit in this report. Existing Nexora architecture and application features were preserved.

> Historical snapshot: this feature audit describes the SQLite persistence implementation before the PostgreSQL migration. Its feature workflow findings are a prior verification record; database, environment, and deployment statements are superseded by the current [README.md](README.md).

## Executive summary

| # | Hackathon requirement | Status |
|---|---|---|
| 1 | Student onboarding and personalised profile | **Fully implemented** |
| 2 | AI-powered career exploration and recommendations | **Fully implemented** |
| 3 | Skill assessments | **Fully implemented** |
| 4 | AI skill-gap analysis | **Fully implemented** |
| 5 | Personalised learning roadmap from goal, current skills, study hours and duration | **Fully implemented** |
| 6 | Practical project recommendations based on career and skill level | **Fully implemented** |
| 7 | Progress dashboard tracking actual student activity | **Fully implemented** |
| 8 | Meaningful AI integration using student-specific information | **Fully implemented** |
| 9 | Resume analysis, mock interviews, portfolio and career readiness | **Fully implemented** |

The existing application already contains connected React screens, authenticated Express APIs, SQLite persistence, and feature-specific AI provider logic. The follow-up implementation addressed the audited gaps by adding week-level roadmap scheduling with weekly time limits, expanding assessments, passing saved CareerDNA preferences to career recommendations, and deriving project difficulty from evidence for the selected career.

“Fully implemented” describes the feature workflow found in source and supported by automated tests; it does not mean every workflow has been tested against a hosted deployment or a live AI provider. Live Gemini operation and hosted deployment were **not verified** in this audit.

## Status definitions

- **Fully implemented:** The core requested workflow exists across the relevant UI/API/data paths and is supported by tests or repository verification.
- **Partially implemented:** A real workflow exists, but an explicit part of the requirement is not fully delivered.
- **Missing:** No meaningful implementation was found.
- **Not verified:** The source does not establish that the feature works in the required runtime environment. This status is distinct from a missing feature.

## Requirement-by-requirement audit

### 1. Student onboarding and personalised profile — Fully implemented

**Evidence**

- Registration collects name, email, optional username, college, degree, graduation year, and password. Sign-in, logout, and persisted account sessions are present.
- Authenticated profile routes retrieve and update student profile fields. Settings also saves the target career, study hours per week, and target learning duration.
- Profile values are stored in SQLite. Career preference answers and analysis are saved per student.
- Student-specific profile and saved activity are loaded through the shared frontend data provider.

**Scope note:** Career target and study schedule are set after account registration through profile/settings workflows; the registration form itself does not collect every planning preference.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [client/src/services/StudentDataContext.jsx](client/src/services/StudentDataContext.jsx), [server/src/index.js](server/src/index.js), [server/src/repository.js](server/src/repository.js), [server/src/database.js](server/src/database.js).

### 2. AI-powered career exploration and recommendations — Fully implemented

**Evidence**

- The career discovery page loads a career catalogue, displays role requirements, lets the student choose a target, and offers AI recommendations and role comparisons.
- Recommendation and comparison requests use the authenticated student's saved profile and skill evidence, are constrained to the supplied career catalogue, and are persisted per account.
- When available, saved CareerDNA question responses are included as interest context for AI career recommendations; the prompt treats preferences as interests rather than evidence of ability.
- Career-catalogue “fit” presentation is labelled illustrative; the application does not represent it as a measured hiring prediction.

**Limitations:** The catalogue is curated and small (four roles in the inspected server source). The displayed catalogue fit label is not an individualized predictive score. AI recommendations use preference and skill context, but no live Gemini request was performed.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [server/src/index.js](server/src/index.js), [server/src/ai.js](server/src/ai.js), [server/src/repository.js](server/src/repository.js).

### 3. Skill assessments — Fully implemented

**Evidence**

- Students can select JavaScript, React, SQL, or Python assessments. Each seeded assessment now has five questions served by the backend; answer keys are not returned to the frontend.
- The backend validates submitted answers, scores attempts, saves history, and records verified evidence for passing scores.
- Assessment history and results are reflected in the student's saved activity and evidence-based career profile.
- Existing seeded assessments are upgraded to the expanded question sets without deleting stored attempts.

**Limitations:** The assessment catalogue still covers four skills and the question sets are concise multiple-choice checks, not comprehensive certification exams.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [server/src/index.js](server/src/index.js), [server/src/repository.js](server/src/repository.js), [server/src/database.js](server/src/database.js).

### 4. AI skill-gap analysis — Fully implemented

**Evidence**

- The backend compares required skills for the student's selected role with saved evidence and computes missing target-role skills.
- The skill-gap analysis endpoint uses this student context, validates generated gaps against the actual missing-skill set, and persists the report.
- The HireReady UI displays skill-gap findings and actionable practice suggestions.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [server/src/index.js](server/src/index.js), [server/src/ai.js](server/src/ai.js), [server/src/repository.js](server/src/repository.js).

### 5. Personalised learning roadmap from goal, current skills, study hours and duration — Fully implemented

**Implemented**

- The profile API persists study hours per week and target learning duration in weeks.
- Roadmap generation receives the target career, evidence-derived skill level, saved evidence, target-role skill gaps, study hours, and learning duration.
- Generated tasks are saved per student; task status changes persist and feed dashboard/readiness progress.
- Both deterministic demo generation and Gemini responses are normalized by the same scheduler. Each generated task receives a persisted week number and its duration is capped by the student's saved weekly study capacity.
- The task limit respects both the target duration and total available hours. Tasks are spread across the selected number of weeks without exceeding the weekly time budget.
- The roadmap UI displays the assigned week, task duration, saved completion status, and schedule settings. User-added tasks remain unscheduled rather than being presented as AI-planned activity.
- An additive SQLite migration adds the optional week number to roadmap tasks; existing roadmap rows and completion history are preserved.

**Verification:** Backend tests cover one-hour/one-week constraints, distribution across a longer plan, weekly capacity, and persistence of assigned weeks. The persistence smoke test verifies the week number survives reopening the database.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [server/src/index.js](server/src/index.js), [server/src/ai.js](server/src/ai.js), [server/src/repository.js](server/src/repository.js), [server/src/database.js](server/src/database.js).

### 6. Practical project recommendations based on career and skill level — Fully implemented

**Evidence**

- The project recommendation endpoint supplies target career, target-role skill gaps, and evidence-derived skill levels for that career's required skills to the AI service.
- Demo recommendations produce scoped project ideas targeting missing skills. Gemini output is validated against the student's saved target-skill gaps, and returned difficulty is normalized to the evidence-derived level.
- The UI displays recommendations and skill-level rationale. A starter project can be started and project evidence submitted; project submissions are persisted and contribute to student evidence and progress.
- Project progress now remains at 0% when merely started and reaches 100% only when the student submits evidence; continuing an already submitted project preserves its submitted status. A one-time additive migration clears the old synthetic 10% start value from in-progress projects.
- Project mentor guidance uses account context and clearly does not claim to have inspected repository files.

**Limitations:** Skill levels are evidence-derived indicators, not formal proficiency measurements. The built-in starter project remains a fixed intermediate template; personalization is in the separate AI recommendations.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [server/src/index.js](server/src/index.js), [server/src/ai.js](server/src/ai.js), [server/src/repository.js](server/src/repository.js).

### 7. Progress dashboard tracking actual student activity — Fully implemented

**Evidence**

- The authenticated dashboard loads account-owned profile, roadmap, assessment, project, interview, portfolio, CareerTwin, and readiness data from API resources.
- Dashboard indicators use saved profile fields, task completion, projects, assessment attempts, completed interviews, portfolio entries, target-skill evidence, and measured readiness categories.
- Roadmap completion and other student actions refresh the relevant data. Readiness is withheld until both a minimum number of categories and evidence/activity items are available.
- The API and repository calculate readiness from persisted activity rather than presenting fixed public-preview values as personal progress.

**Limitations:** Readiness is an activity-based summary, not an employment prediction. Career preparation measures three saved milestones (resume analysis, portfolio introduction, and at least one portfolio project); it does not grade their quality.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [client/src/services/StudentDataContext.jsx](client/src/services/StudentDataContext.jsx), [server/src/index.js](server/src/index.js), [server/src/repository.js](server/src/repository.js).

### 8. Meaningful AI integration using student-specific information — Fully implemented

**Evidence**

- A shared Gemini provider supports career recommendations/comparisons, CareerDNA reflection, CareerTwin, skill gaps, roadmap generation, project recommendations/mentor, resume analysis, interview questions/feedback, HireReady, and Career Copilot.
- Authenticated feature routes construct context from the current student's profile, target role, skill evidence, gaps, roadmap, projects, assessments, interviews, resume, or readiness data as appropriate.
- Structured response validation and feature-specific checks constrain generated results to supplied roles, skills, evidence, and readiness. AI reports are labelled by mode and stored per account where applicable.
- Provider modes include live AI, deterministic demo, and labelled demo fallback. Controlled tests cover successful mocked responses and failure/fallback paths.

**Not verified:** No live Gemini request was made, and no deployed environment, real API key/quota, or production model availability was tested. Without a configured provider key, the application intentionally uses labelled deterministic demo output; this is not a live AI response.

**Key files:** [server/src/ai.js](server/src/ai.js), [server/src/index.js](server/src/index.js), [server/src/repository.js](server/src/repository.js), [README.md](README.md).

### 9. Resume analysis, mock interviews, portfolio and career readiness — Fully implemented

**Resume analysis**

- Supports pasted text and PDF/DOCX uploads, validates upload size/type/signature, extracts text, and saves the analysis per student.
- Compares literal resume keyword coverage with target-role skills and returns AI suggestions. Original uploads have owner-scoped listing, download, and deletion routes.
- Keyword coverage is not a comprehensive resume-quality evaluation; its score is explicitly described as literal target-skill coverage.

**Mock interviews**

- Students select a career, interview type, and difficulty; the backend generates a practice question and stores a per-student session.
- Answer submission generates coaching feedback and saves the completed session and feedback. These sessions feed communication readiness.
- The feature is a persisted question-and-answer practice flow, not a live voice or multi-turn interview simulation.

**Portfolio**

- Students can save an introduction, add portfolio project entries, and set public/private visibility. Private portfolios are not returned by the public portfolio route.
- Portfolio data persists in SQLite. The inspected UI's basic add-project form captures a title and uses a generic description; it is not a full portfolio publishing/editor workflow.

**Career readiness**

- HireReady calculates measured categories from persisted technical evidence, project submissions, completed interviews, career-preparation milestones, roadmap completion, and target alignment.
- The career-preparation category is unavailable before any of its three milestones is saved, then reflects the share of those milestones completed rather than treating a resume upload alone as full readiness.
- AI readiness and skill-gap analyses use saved readiness/skill context, and aggregate readiness is withheld until sufficient activity exists.

**Key files:** [client/src/App.jsx](client/src/App.jsx), [server/src/index.js](server/src/index.js), [server/src/ai.js](server/src/ai.js), [server/src/repository.js](server/src/repository.js), [server/src/database.js](server/src/database.js).

## Architecture and persistence observed

- **Frontend:** React/Vite single-page application with feature screens in [client/src/App.jsx](client/src/App.jsx), API access in [client/src/services/api.js](client/src/services/api.js), and shared authenticated student data in [client/src/services/StudentDataContext.jsx](client/src/services/StudentDataContext.jsx).
- **Backend:** Express API and authenticated feature routes in [server/src/index.js](server/src/index.js); AI provider and validation in [server/src/ai.js](server/src/ai.js).
- **Database:** SQLite schema in [server/src/database.js](server/src/database.js), with student-scoped persistence operations in [server/src/repository.js](server/src/repository.js).
- **Testing/deployment:** Frontend and backend Vitest suites are present. Deployment configuration exists in [render.yaml](render.yaml) and [client/vercel.json](client/vercel.json); repository configuration is not evidence that a deployment is live.

## Verification performed

| Check | Result |
|---|---|
| Frontend tests (`npm test` in `client/`) | Passed: 15 tests |
| Backend tests (`npm test` in `server/`) | Passed: 57 tests across 2 files |
| Backend persistence script | Passed, including scheduled roadmap week persistence |
| Backend security script | Passed |
| Frontend lint (`npm run lint`) | Passed |
| Production frontend build (`npm run build`) | Passed |
| Live Gemini provider call | Not performed |
| Hosted deployment / production student workflow | Not verified |

The automated tests use controlled or isolated test data; passing them does not establish live Gemini availability or hosted deployment behavior. The repository's [FINAL_PROJECT_AUDIT.md](FINAL_PROJECT_AUDIT.md) also documents an earlier local demo-mode walkthrough; it is treated as repository documentation, not as a live deployment verification in this audit.

## Priority gaps and verification items

1. **Verify live AI operation:** Configure a valid backend-only Gemini key/model in a controlled environment and verify representative student-specific feature requests report live AI mode, not demo or fallback.
2. **Verify hosted deployment:** Exercise registration, saved data, uploads, AI mode, and persistence against the deployed services if/when deployed.
3. **Consider feature depth:** Expand the four-skill assessment catalogue and deepen question coverage; improve the basic portfolio editor and interview practice flow if judging criteria expect richer implementations.

## Final conclusion

Nexora implements the nine requested requirements at the core workflow level using its existing architecture and persistent student data. The follow-up work completed week-budgeted roadmap scheduling, expanded the existing assessments, added saved preference context to AI career recommendations, and made project difficulty specific to target-career skill evidence. Automated tests, lint, and the production frontend build pass. Live Gemini and hosted-environment behavior remain unverified.
