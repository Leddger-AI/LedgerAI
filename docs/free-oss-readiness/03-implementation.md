# 03 — Implementation

Every change, grouped by area, with the files involved and the reasoning. Paths are
relative to the repository root.

---

## 1. Time instead of money

### 1.1 Shared helper — `server/utils/meetingCost.js`

One module defines the numbers so the meetings list, the budget overview and budget
alerts can never disagree:

```js
meetingHours(meeting)        // duration_minutes / 60, rounded to 0.01
computePersonHours(meeting)  // hours × max(attendees, 1), rounded to 0.01
currentBudgetMonth(now)      // { monthStart: '2026-12-01T00:00:00.000Z', monthTag: '2026-12' } — UTC
```

`currentBudgetMonth` fixes bug B2: it builds the month start with `Date.UTC(...)` instead
of a local-time `Date` converted to UTC.

### 1.2 API changes

| Route | Before | After |
|:--|:--|:--|
| `GET /api/meetings` | Raw rows (no cost) | Each meeting adds `hours` and `personHours`; no `cost`, no `hourlyRate` |
| `GET /api/budgets` | `monthlyCap` (dollars) | Adds `monthlyHours` (same stored value, now hours) |
| `POST /api/budgets` | `monthlyCap` required | `monthlyHours` (or legacy `monthlyCap`), must be a finite number ≥ 0 |
| `GET /api/budgets/overview` | `spent` (dollars), `hourlyRate`, local-time month | `usedHours`, `monthlyHours`, `pct`, `unit: 'person-hours'`, UTC month |
| `GET /api/projects` | `budget` from the Project document | `budget` taken from the matching time budget, so Projects and Time budgets always agree |
| `POST/PATCH /api/projects` | `budget` (dollars, default 5000) | `monthlyHours` or `budget` — hours, default 0 |
| `POST/PATCH /api/team-members` | `rate` required (default 75) | `rate` removed |
| `GET /api/export?scope=…` | `Budget`, `HourlyRate` columns | `MonthlyHoursBudget`; no rate column |
| `GET/POST/DELETE /api/rates` | Hourly rates | **Removed** |
| `POST /api/meetings/cost` | Cost preview | **Removed** |
| `POST /api/meetings` | No title validation; always ran budget alerts | `title` required (400); alerts skipped for unattributed meetings |
| `POST /api/alerts` | 500 on missing title | 400 `title is required` |

The `MeetingRate` model remains only so old rows are still included in data export and
account deletion.

### 1.3 Budget alerts — `server/utils/budgetAlerts.js`

Sums person-hours for the project in the UTC month and compares with the hour budget.
Alert title: `Time budget 80%: <project> (2026-12)`; description:
`Meetings for <project> have used 4.3 person-hours this month (85% of the 5-hour budget).`

### 1.4 Models

- `Project.budget` — documented as monthly person-hours; default changed 5000 → 0.
- `ProjectBudget.monthlyCap` — documented as hours.
- `TeamMember.rate` — no longer required (legacy field).

### 1.5 Screens

| Screen | Change |
|:--|:--|
| Home (`pages/DashboardHome.jsx`) | "Meeting time" KPI and chart in hours; "Time by project"; local initials instead of external avatar images |
| Command Center (`pages/OverviewDashboard.jsx`) | All cards in hours; removed the fake "alert above $" threshold (it created an alert immediately); links to Time budgets |
| Time budgets (`pages/Budgets.jsx`) | Rewritten: hour budgets, project picker from the user's projects, 80% amber / 100% "Over budget" |
| Live timer (`pages/LiveTicker.jsx`) | Rewritten: shows elapsed time and person-minutes/hours; saves start/end time (fixes B9) and an optional project; 1 s tick instead of 0.5 s |
| Projects (`ProjectsView.jsx`) | Rewritten: user's projects only, monthly hour budget edited inline, % uses this month's hours, meetings table |
| Team (`TeamsView.jsx`) | Rewritten: no rates; add/edit hours/remove; departments from Settings |
| Reports (`ReportsView.jsx`) | Rewritten: hours by weekday and project; working "This Month" filter (B10); CSV in hours |
| Calendar (`CalendarView.jsx` + `.css`) | Rewritten: saves meetings to the account (B7), real "today" (B8), every meeting of a day listed, date/time/length/attendees/project form |
| Settings | Hourly-rate fields removed from AI and Appearance; fake model picker removed; demo-mode text corrected |
| Copy | Landing tag "Free & open source"; Welcome, privacy policy, welcome email and page title rewritten |
| Spreadsheet | Currency button removed from the toolbar |

The dashboard's shared data in `App.jsx` (`dynamicData`) now exposes `totalHours`,
`hoursOverTime` and `hoursByProject`; `projectHoursShare` replaces `projectSpendsSum`.

---

## 2. Only the user's data

| Component | Before | After |
|:--|:--|:--|
| AI classifier (`server/utils/aiClassifier.js`) | Fixed list of four sample projects | Receives the user's projects (`name`, `code`, `description`); with none → `Unattributed`, no model call |
| Keyword fallback | Regexes mapping to sample projects | Scores the meeting text against the user's project names, codes and descriptions |
| Model answer matching | Exact string match | `matchProject()` accepts case changes, `Name (CODE)` and bare codes, but only the user's projects |
| Attribution Queue | Sample project list | User's projects; clear note when there are none |
| Alerts | Invented history | Only real alerts; resolved list from the data |
| Meet | Five invented interviews | Empty until the user schedules one |
| Recruiting Analysis | Invented funnel and two invented charts | Pipeline from real candidates; empty state otherwise |
| Knowledge Base | Sample document and Slack thread | Empty; example moved to the placeholder |
| Export | "Sample" history, demo rows | Session history only; demo mode asks to sign in |
| GitHub analysis (`components/GithubAnalysis.jsx`) | Hash-generated commit grid, canned praise, invented languages | Real public repos and language mix from the GitHub API; honest messages for none/not found/rate-limited |
| Sidebar | "46" badge on Email | Removed |

---

## 3. Responsive layout

### 3.1 App shell (`src/App.jsx`, `src/App.css`)

| Width | Layout |
|:--|:--|
| ≥ 1200 px | Unchanged: icon rail + section sidebar + page |
| 768–1199 px | Section sidebar becomes a slide-in **drawer**; a compact top bar shows the section and page with a menu button |
| < 768 px | Icon rail becomes a **bottom tab bar**; drawer as above; 16 px page padding |

Navigation items became real `<button>`s with `aria-current`, focus rings and 44 px touch
targets; the drawer closes on selection, backdrop click or Escape. Flex children got
`min-width: 0` so wide content can no longer push the page sideways.

### 3.2 Page fixes

| Problem | Fix |
|:--|:--|
| Template builder: fixed 900 px preview frame | Frame fills its column below 993 px |
| Template builder on laptops (993–1439 px): preview ~89 px | Two-column grid (components / preview); inspector moves to a full-width row |
| Builder grids `1fr` expanding to long field names | `minmax(0, 1fr)`; long layer names truncate |
| Email automation / Drafts: side panels squeezing the main panel | Stack vertically below 1024 px (rules live in each page's own stylesheet so load order can't override them) |
| Grids with `minmax(280px…)`/`(320px…)` | `minmax(min(100%, 280px), 1fr)` so they shrink on phones |
| Settings profile rows (220 px label column) | Stack on phones via a CSS variable |
| `@media (maxWidth: 768px)` typo | `max-width` |
| Visually-hidden labels widening table pages | `.table-scroll { position: relative }` |
| Inline `1fr 1fr` grids (Knowledge Base) | Auto-fit grids |

Shared building blocks were added to `pages/HomePages.css` (stat tiles, form grid, card
grid, scrollable tables, chip filters, option cards) and reused by the rewritten pages.

---

## 4. Speed and memory

| Change | Effect |
|:--|:--|
| Dashboard pages converted to `React.lazy` with a Suspense boundary around the page area only | Each page's code downloads when opened; the sidebar never blanks |
| `xlsx` loaded with `import()` only when exporting to Excel | Spreadsheet code no longer in the export page bundle |
| `vite.config.js`: only React core is a named chunk, matched by exact package folder | Previously a shared helper in the forced `charts`/`sheets` chunk made every first visit preload it; a loose `/react/` match also captured `@fortune-sheet/react` |
| Intro animation: landing page only, once per session | Reloads and deep links open instantly |
| Sign-in minimum loader 5 s → 0.6 s | — |
| Gemini: `-latest` models, 8 s timeout per model, key in header | Classification ~0.7 s instead of up to ~24 s |
| Live timer ticks once per second | Half the re-renders |

**Measured:** first-load JavaScript went from ~1.45 MB to ~191 KB gzipped (entry 120 KB +
React 71 KB).

---

## 5. Knowledge Base text extraction

`server/utils/documentText.js` turns uploads into text:

| Type | Handling |
|:--|:--|
| `.pdf` | `unpdf@2.2.1` (loaded on demand; ESM) |
| `.docx` | `mammoth@1.13.0` |
| `.txt`, `.md`, `.csv`, `.json`, `.log` | UTF-8 |
| `.doc` | 415 with "save as .docx or PDF" |
| Anything else | 415 listing supported types |

Text is normalised (line endings, trailing spaces, blank-line runs). Parse failures return
422 ("may be scanned, encrypted or damaged"); empty text returns 400 mentioning OCR. Both
dependencies are pinned to releases more than three weeks old.

---

## 6. Settings

- **Profile save** (`PUT /api/user/profile`): if the database lacks `profiles.timezone`,
  the update is retried without it and the response carries a `warning`; the page shows it.
- **Avatar upload** verified end to end (WebP conversion, Cloudinary, profile URL, delete).

---

## 7. Security

| ID | Change | File |
|:--|:--|:--|
| S1 | In production without `CORS_ORIGINS`, allow only `FRONTEND_URL`; startup check fails loudly if neither is set | `server/index.js`, `server/startupCheck.js` |
| S2 | Contributor wall: 5 additions per IP per hour (still public by design) | `server/index.js` |
| S3 | Recruiter access code: 10 characters from a 32-symbol alphabet via `crypto.getRandomValues` (~50 bits, no modulo bias); OAuth `state`: 128-bit random nonce | `pages/RecruiterDashboard.jsx`, `pages/StudentPortal.jsx` |
| S4 | Gemini key sent as `x-goog-api-key` header | `server/utils/geminiClient.js` |
| — | Contributor wall shows its error messages; success text no longer claims "repository access" | `CollaboratorNetwork.jsx` |

---

## 8. Tooling

### 8.1 ESLint (`eslint.config.js`)

Separate configurations for browser code (`src/`), Node code (`server/`, CommonJS) and
Jest tests; `_`-prefixed names allowed as intentionally unused; React-compiler advisories
as warnings. Unused imports and variables were removed (including 14 unneeded
`import React` lines). Result: **0 errors, 35 warnings** (from 2,030 problems).

### 8.2 Tests run anywhere

`server/tests/setupEnv.js` (wired through `jest.config.js` `setupFiles`) provides dummy
values for variables tests need (encryption key, Google placeholders, Mongo URI) without
overriding a real `.env`. All 319 tests pass with no `.env` present.

### 8.3 GitHub Actions

- `.github/workflows/ci.yml` — on pull requests and pushes to `main`: lint + build
  (frontend job) and backend tests (with a MongoDB binary cache).
- `.github/workflows/keep-alive.yml` — daily ping of `KEEPALIVE_URL` with retries for a
  sleeping Render instance; does nothing if the secret is unset.

---

## 9. Legacy budget migration

`server/utils/legacyBudgetMigration.js` and `server/scripts/migrate-legacy-budgets.js`
convert dollar budgets to hours exactly (`hours = dollars ÷ owner's default rate`, or $75
if none). A required `--before <date>` cutoff limits it to records last changed before the
time-based release, and a marker document in the `migrations` collection prevents a second
run. Dry run by default; `--apply` writes. Usage in [doc 06](./06-operations-runbook.md).

---

## 10. New and changed files

**New:** `server/utils/meetingCost.js`, `server/utils/documentText.js`,
`server/utils/legacyBudgetMigration.js`, `server/scripts/migrate-legacy-budgets.js`,
`server/tests/{meetingCost,documentText,legacyBudgetMigration}.test.js`,
`server/tests/setupEnv.js`, `src/CalendarView.css`, `.github/workflows/{ci,keep-alive}.yml`,
this folder.

**Rewritten:** `ProjectsView.jsx`, `TeamsView.jsx`, `ReportsView.jsx`, `CalendarView.jsx`,
`AlertsView.jsx`, `AnalysisView.jsx`, `ExportView.jsx`, `pages/Budgets.jsx`,
`pages/LiveTicker.jsx`, `components/GithubAnalysis.jsx`,
`settings/AppearanceSection.jsx`, `server/utils/aiClassifier.js`,
`server/utils/geminiClient.js`.
