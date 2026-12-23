# 01 — Research & Audit

This document records how the application was analysed and everything found, with the
evidence for each finding. It is the baseline the rest of the work is measured against.

---

## 1. Method

The audit combined five sources of evidence. No finding below relies on reading code alone.

| Method | Tooling | What it answers |
|:--|:--|:--|
| Static review | Read `README.md`, `docs/`, `server/index.js` (128 routes), `src/App.jsx`, every view | What is supposed to exist and how it is wired |
| Automated checks | `jest` (backend), `eslint`, `vite build` | Does it pass its own tests, lint and build? |
| Live service probes | `curl` against the local API, Supabase, Gemini | Are external dependencies actually reachable? |
| Signed-in API walkthrough | `fetch` calls with a real Supabase session on a dedicated test account | Does each feature work end to end with real data? |
| Browser testing | Built-in browser pane, phone (375 px), tablet (768 px), laptops (1024/1280 px) | Does each screen render correctly, and does it show real data? |

A dedicated QA account (a `+ledgerqa` alias of the owner's Gmail) was created so testing
never touched real user data. Its credentials live in `.claude/test-account.local.json`
(git-ignored).

---

## 2. Starting state

### 2.1 Build, tests and lint

| Check | Result | Notes |
|:--|:--|:--|
| Backend tests | 289 / 289 passing, 21 suites | Several only passed because of the developer's local `.env` (found later, §4.6) |
| Frontend tests | None | No unit or browser tests existed |
| `vite build` | Succeeds | Main chunk 947 KB, `sheets` chunk 4.2 MB (1 MB gzipped) |
| ESLint | 2,030 problems | 1,906 were `no-undef`: Node and Jest files were linted with *browser* globals |

### 2.2 External services

| Service | Finding |
|:--|:--|
| Supabase | **Paused.** Requests landed on Supabase's `hibernation-pool` host (Cloudflare 526). The free tier pauses after inactivity; the app's 12-hour keep-alive timer cannot fire while a free Render instance sleeps. After the owner restored it, all auth and data routes worked. |
| MongoDB | Healthy |
| Gemini | Of the three configured models, `gemini-3.8-flash` hung >25 s, `gemini-3.8-flash-lite` and `gemini-2.5-flash-lite` returned 404. There was no request timeout, so a meeting save waited ~24 s and then fell back to keyword matching. `gemini-flash-lite-latest` answered in ~2 s. |
| Cloudinary | Configured and working |
| Gmail (OAuth) | Token valid, but `GOOGLE_EMAIL` was still the placeholder `your_email@gmail.com`, so notification emails failed |

---

## 3. Feature walkthrough (signed in, real data)

Each flow was exercised with real records on the QA account.

| Area | Flow tested | Result |
|:--|:--|:--|
| Meetings | Create, list, AI classify, override attribution, split 60/40 | Worked; split correctly rejected 140% |
| Budgets & alerts | Set a cap, add a dated meeting, check overview and alerts | Alert fired at 160%, but see bugs B1–B3 |
| Templates & forms | Save draft → publish → submit public form (logged out) → submission → candidate | Worked end to end |
| Candidates & interviews | Status change, interview with Jitsi room, `.ics` download, complete | Worked |
| Analytics & export | Overview, field analysis, trends, recruiting analysis, CSV/PDF export | Worked |
| Knowledge Base | Ingest `.txt` + Slack thread, ask a question | Gemini answered with correct citations in ~4 s |
| Settings | Departments, data export, suppressions, Cloudinary status | Worked; profile save failed (B4) |
| Isolation | Request another user's meeting | Correctly `404` |

### Bugs found in the walkthrough

| ID | Bug | Evidence |
|:--|:--|:--|
| B1 | Home always showed **$0** meeting spend | `App.jsx` read `m.cost`, which the API never returned |
| B2 | Budget month wrong in India | Month start built in local time then converted to UTC: in IST, 1 Dec 00:00 became 30 Nov 18:30 UTC, so December was labelled "2026-11" |
| B3 | Meetings without a start time never counted toward budgets | Overview filtered `start_time >= monthStart`; `null` never matches |
| B4 | **Settings → Profile save always failed** | Live database lacked the `profiles.timezone` column the UI always sends |
| B5 | `POST /api/alerts` returned 500 for a missing title | Database NOT NULL violation surfaced as a server error |
| B6 | Notification emails failed locally | Placeholder sender address |

---

## 4. Product-level problems (owner's problem statement)

The owner clarified the product direction: **LedgerAI is free and open source**; users own
their data (long term: in their own Google Drive); there must be **no money, payments or
subscriptions** anywhere; every page must show **only the user's own data**, with an empty
state when there is none; and it must work well on **phone, tablet and laptop** with low
latency and low memory use. The audit against that statement found:

### 4.1 Money everywhere

218 money references across 24 frontend files, plus the backend:

- Home KPIs and charts in dollars ("$240 Attributed", "Meeting spend")
- Budgets as dollar caps; Live Ticker "watch the money tick"; burn rate per minute
- Projects with dollar budgets; Teams with hourly rates and "HR burden"
- Reports "Budget burden", "Audit cost"; Calendar "Attributed HR cost"
- Hourly-rate settings in two places; `/api/rates` and `/api/meetings/cost` endpoints
- Landing page tag "$10K/Month"; welcome email "HR cost intelligence"; privacy policy "burn rates"
- Spreadsheet toolbar currency button

### 4.2 Fake and sample data

| Location | Fake content |
|:--|:--|
| Projects | Four sample projects ("Project Phoenix", "Client ABC Onboarding", …) with invented leads and budgets |
| Calendar, Reports, Attribution, App modal | The same four projects hardcoded in dropdowns and colour logic |
| AI classifier (server) | Could only ever answer one of those four projects |
| Teams | Six invented people with stock photos and hourly rates |
| Meet | Five invented candidates and interviews |
| Recruiting Analysis | Invented funnel (180 sourced → 8 hired), source-quality and time-to-hire charts |
| Alerts | Invented resolution history ("VP Marcus Vance approved +$2,500") |
| Knowledge Base | Sample document and pre-filled Slack thread shown when signed out or on error |
| Export | A "Sample" history entry and demo rows |
| Sidebar | Hardcoded "46" badge on Email |
| Recruiter page — GitHub analysis | Commit grid generated from a hash of the username; canned praise ("Demonstrates robust code structuring…"); invented languages when GitHub had none |

### 4.3 Layout

Measured with an automated sweep (method in [doc 04](./04-testing-and-verification.md#3-layout-sweep)):

- **Phone (375 px):** both sidebars (64 + 280 px) were always shown; the page area was pushed off-screen. Unusable.
- **Tablet (768 px):** page area 360 px wide; 18 of 28 pages had content past the right edge. Template builders needed ~1,230 px.
- **Laptop (1280 px):** template builder preview squeezed to ~89 px — text rendered one letter per line.
- `settings.css` contained `@media (maxWidth: 768px)` — invalid, so its phone rules never applied.

### 4.4 Latency and memory

- Every first visit downloaded the 4.2 MB spreadsheet bundle (~1 MB gzipped) and the chart library, because `ExportView` statically imported `xlsx` and `manualChunks` forced libraries into named chunks the entry depended on.
- A full-screen intro animation played for up to 8 s on **every** reload of every page.
- Sign-in enforced a 5-second minimum loader.
- Per-meeting avatars were fetched from an external service.

### 4.5 Functional bugs found by reading views

| ID | Bug |
|:--|:--|
| B7 | Calendar "Schedule" only added a meeting to screen state — **never saved**; lost on reload |
| B8 | Calendar highlighted day **13** as "today" (hardcoded) |
| B9 | Live Ticker saved meetings without a start time (so they never counted toward budgets) |
| B10 | Reports "This Month" filter did nothing; pie palette included white |
| B11 | Edit-attribution modal in `App.jsx` could never be opened (dead code) |

### 4.6 Security and operations

| ID | Finding |
|:--|:--|
| S1 | API allowed every origin in production if `CORS_ORIGINS` was unset |
| S2 | Public contributor-wall endpoint allowed 15 writes/min per IP |
| S3 | Recruiter access code (which derives an AES key) and GitHub OAuth `state` came from `Math.random()` |
| S4 | Gemini API key sent in the URL query string (lands in proxy logs) |
| S5 | No CI; lint unusable (2,030 problems) |
| S6 | 34 tests failed without the developer's `.env` — CI would have been red from day one |
| S7 | No external keep-alive → Supabase pauses (it did, during this audit) |

---

## 5. Summary of findings

| Category | Count |
|:--|:-:|
| Functional bugs (B1–B11) | 11 |
| Security / operations issues (S1–S7) | 7 |
| Screens with money | 13 + backend |
| Screens/components with fake data | 11 |
| Screens unusable on phone | 37 of 37 |

These findings drove the plan in [doc 02](./02-plan-and-decisions.md).
