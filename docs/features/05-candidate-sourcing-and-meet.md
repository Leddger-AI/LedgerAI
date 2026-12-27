# 05 — Candidate Sourcing, GitHub Profiling, Meet (Google Meet + ICS) & Recruiting Analysis

> **Status:** Production-Ready | **Files:** [`src/pages/SourcingPage.jsx`](../../src/pages/SourcingPage.jsx), [`src/pages/InterviewsPage.jsx`](../../src/pages/InterviewsPage.jsx), [`src/pages/AnalysisPage.jsx`](../../src/pages/AnalysisPage.jsx), [`src/pages/ApplicationsPage.jsx`](../../src/pages/ApplicationsPage.jsx), [`src/pages/ApplyPage.jsx`](../../src/pages/ApplyPage.jsx), [`server/utils/githubAnalyzer.js`](../../server/utils/githubAnalyzer.js), [`server/utils/icsInvite.js`](../../server/utils/icsInvite.js)

---

## 1. Research & Problem Statement
- Concurrent form submissions from the same applicant email can create duplicate candidate records if not serialized in the database.
- Recruiters need automated GitHub tech-stack profiling, instant video interview scheduling without paid external APIs, and live funnel conversion metrics.

---

## 2. Architecture & Implementation
1. **Atomic Candidate Linking (`server/application_candidate_migration.sql`):**
   - `POST /api/forms/:draftId/submit` invokes PostgreSQL RPC `public.record_form_submission(...)`.
   - Uses a transaction-level advisory lock on `(owner_id, normalized_email)` to reuse or create a candidate in `candidates` and link `form_submissions.candidate_id`.
   - `SourcingPage.jsx` and `CandidatePanel.jsx` manage statuses (`new`, `needs_contact_review`, `screening`, `interview`, `offer`, `hired`, `rejected`, `withdrawn`).
2. **GitHub Tech Stack & Role Profiler (`server/utils/githubAnalyzer.js`):**
   - Fetches candidate public repos (cached 1h in memory) and classifies roles (`Frontend`, `Backend`, `Fullstack`, `DevOps`, `Data`, `Mobile`) with language breakdowns.
3. **Candidate Meet (`src/pages/InterviewsPage.jsx` + `server/models/Interview.js` + `server/utils/icsInvite.js`):**
   - Schedules interviews and makes **Google Meet** rooms in the recruiter's own Google account ([`googleMeet.js`](../../server/utils/googleMeet.js)), or uses a link of their own. The call, its transcript and the [recorder](../../extension) are described in [phase 16](../redesign-2027/phases/phase-16.md).
   - Uses the open-source **`ics`** npm package to generate RFC 5545 `.ics` calendar invites, attaching them to invitation emails and exposing `GET /api/interviews/:id/ics`.
4. **Recruiting Analysis (`src/pages/AnalysisPage.jsx` + `server/utils/recruitingFunnel.js` + `GET /api/analysis/recruiting`):**
   - Counts how many candidates ever reached each step, how many went on, and where the others left. The steps come from the history of status changes in `AuditLog`, so a rejected candidate still counts for the steps they reached. Also gives the average days until somebody is hired.
5. **Private applications (`src/pages/ApplicationsPage.jsx`, `src/applications/`, `src/pages/ApplyPage.jsx`, `server/routes/applications.js`):**
   - A recruiter makes a link and chooses what to ask. The candidate's browser encrypts the answers and the resume with the recruiter's public key (`src/utils/portalCrypto.js`), so the server never has a readable copy. See [the lifecycle](../connections/14-application-candidate-lifecycle.md#private-applications).
6. **Candidates from a file (`src/components/ImportCandidates.jsx`, `server/routes/candidates.js`):**
   - Adds up to 500 people from an Excel or CSV file. Somebody whose email address is already there stays as they are. A person who was already hired when they were added does not count in the average time to hire.

---

## 3. API Endpoints & Testing
- **Endpoints:** `GET /api/candidates`, `GET/PATCH /api/candidates/:id`, `POST /api/candidates/:id/notes`, `DELETE /api/candidates/:id/notes/:noteId`, `GET/POST /api/interviews`, `PATCH /api/interviews/:id`, `GET /api/interviews/:id/ics`, `GET /api/analysis/recruiting`, `GET /api/analytics/templates/:draftId/github`, `POST /api/candidates/import`, and `/api/recruiter/*` ([list](../api-endpoints.md#private-applications)).
- **Tests:** [`server/tests/icsInvite.test.js`](../../server/tests/icsInvite.test.js), `Candidate API` in `api.test.js`, [`server/tests/teamAndHiring.test.js`](../../server/tests/teamAndHiring.test.js) and [`e2e/hiring.spec.js`](../../e2e/hiring.spec.js), [`server/tests/meet.test.js`](../../server/tests/meet.test.js), [`e2e/meet.spec.js`](../../e2e/meet.spec.js), [`e2e/recorder.spec.js`](../../e2e/recorder.spec.js), [`server/tests/applications.test.js`](../../server/tests/applications.test.js) and [`e2e/applications.spec.js`](../../e2e/applications.spec.js).
