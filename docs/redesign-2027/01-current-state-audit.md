# 01. Current state, page by page

Checked on 23 December 2026 against `main` at commit `e8a3f53`, the version that is live.

## How it was checked

- The real frontend and the real API ran together with a real MongoDB. Supabase and Google were the stand-ins from `e2e/`, so **real Google sign-in, email delivery, Drive and Calendar were not tested**.
- One account was filled through the app's own API with projects, meetings, an interview, a spreadsheet, an email draft and a form that a visitor submitted. Those records are test records made for this check. A second account was left empty.
- 46 pages were opened at 1440 x 900 and 390 x 844. **None crashed and none had a failing API call.** The public form was opened and submitted separately.
- GitHub checks on this commit pass: backend tests, browser tests, lint and build.

"Works" below means the page loads, shows the account's own data and passed those checks. It does not mean every button was pressed.

## Overall result

The product works, but it is **not perfect yet**. The biggest problems:

1. **Typing is lost when a second tab is opened.** Reproduced: type in "Add meeting", open LedgerAI in another tab, and the first tab shows the full-screen loader and forgets the text. Cause: in `src/App.jsx` the `SIGNED_IN` handler treats the first event in a restored tab as a new login, because `lastSignedInUidRef` is not set when a saved session is restored. The loader then replaces the page.
2. **The landing page advertises features that do not exist.** See [02](./02-real-data-audit.md).
3. **There is no single design.** 33 of 46 measured pages have no main heading (`h1`), 29 contain text under 12 px, and the public pages use a different look from the dashboard.

## Design debt in numbers

| Measure | Today | Target |
|:--|--:|--:|
| Inline `style={{` blocks in `src/` | 1,174 | under 100 |
| Distinct 6-digit colours in code | 176 | about 30 tokens |
| Distinct pixel text sizes in code | 32 | 8 |
| Distinct shadows | 103 | 3 |
| Font families on the landing page | 7 | 2 |
| Images downloaded by the landing page | 1.7 MB | under 300 KB |
| Time until the landing page can be used on a first visit | about 6-7 s (animated intro, can be skipped) | under 2.5 s |

The last two were single measurements of the live site from a cloud machine. Expect different values on other connections.

## All 47 pages

| # | Page | Address | Data comes from | State | Phase |
|--:|:--|:--|:--|:--|--:|
| 1 | Landing | `/` | Static text; contributor wall from `/api/collaborators` | Misleading | 12 |
| 2 | Sign in | `/login` | Supabase Auth | Works | 10 |
| 3 | Welcome | `/welcome` | Static | Works | 12 |
| 4 | Privacy policy | `/privacy` | Static | Works | 10 |
| 5 | Terms | `/terms` | Static | Works | 10 |
| 6 | Email preferences | `/unsubscribe` | `/api/email/unsubscribe` | Unstyled | 0 |
| 7 | Public form | `/form/:title/:id` | `/api/forms/:id` | Works | 7 |
| 8 | Recruiter flow | `/recruiter` | `/api/recruiter/*`, GitHub public API | Partly working | 11 |
| 9 | Candidate flow | `/candidate-flow` | `/api/recruiter/codes/:code` | Works | 11 |
| 10 | CSV analytics | `/analytics` | A CSV held in the browser tab | Thin | 11 |
| 11 | Home | `/dashboard` | `/api/meetings` | Works | 4 |
| 12 | Command Center | `/dashboard/command-center` | `/api/meetings`, `/api/command-center` | Partly working | 4 |
| 13 | Attribution queue | `/dashboard/attribution` | `/api/meetings` | Works | 5 |
| 14 | Live timer | `/dashboard/live-ticker` | Browser clock, saves to `/api/meetings` | Works | 5 |
| 15 | Time budgets | `/dashboard/budgets` | `/api/budgets/overview` | Works | 5 |
| 16 | Alerts | `/dashboard/alerts` | `/api/alerts` | Works, one defect | 5 |
| 17 | Calendar | `/dashboard/calendar` | `/api/meetings`, Google Calendar | Works | 5 |
| 18 | Projects | `/dashboard/projects` | `/api/projects`, `/api/meetings` | Works | 6 |
| 19 | Teams | `/dashboard/teams` | `/api/team-members` | Typed by hand | 6 |
| 20 | Sourcing | `/dashboard/sourcing` | `/api/candidates`, `/api/submissions` | Works | 6 |
| 21 | Meet | `/dashboard/meet` | `/api/interviews`, Jitsi | Works | 6 |
| 22 | Student template | `/dashboard/templates/student` | `/api/drafts` | Works | 7 |
| 23 | Employee template | `/dashboard/templates/employee` | `/api/drafts` | Works | 7 |
| 24 | Team template | `/dashboard/templates/team` | `/api/drafts` | Works | 7 |
| 25 | Drafts | `/dashboard/templates/drafts` | `/api/drafts` | Works | 7 |
| 26 | Active forms | `/dashboard/templates/active` | `/api/drafts` | Works | 7 |
| 27 | Scheduled forms | `/dashboard/templates/scheduled` | `/api/drafts/scheduled` | Works | 7 |
| 28 | Preview Studio | `/dashboard/templates/studio` | `/api/drafts/:id` | Works | 7 |
| 29 | Email | `/dashboard/email-automation` | `/api/email/*` | Works | 8 |
| 30 | Email body | `/dashboard/templates/email-body` | `/api/email/drafts` | One invented number | 8 |
| 31 | Bulk campaign | `/dashboard/bulk-campaign` | `/api/email/send` | Works | 8 |
| 32 | Roster Studio | `/dashboard/roster-studio` | `/api/spreadsheets` | Partly working | 8 |
| 33 | Files | `/dashboard/files` | `/api/spreadsheets/metadata` | Works | 8 |
| 34 | Sent | `/dashboard/sent` | `/api/email/campaigns` | Works | 8 |
| 35 | Schedule | `/dashboard/schedule` | `/api/email/scheduled` | Works | 8 |
| 36 | Recruiting analysis | `/dashboard/analysis` | `/api/analysis/recruiting` | Works | 9 |
| 37 | Template analytics | `/dashboard/template-analytics` | `/api/analytics/*` | Works | 9 |
| 38 | Reports | `/dashboard/reports` | `/api/meetings` | Works | 9 |
| 39 | Export | `/dashboard/export` | `/api/export` | Works | 9 |
| 40 | Knowledge base | `/dashboard/knowledge-base` | `/api/kb/*` | Works, misleading words | 9 |
| 41 | Profile | `/dashboard/settings/profile` | `/api/user/profile` | Works | 10 |
| 42 | Departments | `/dashboard/settings/departments` | `/api/user/departments` | Works | 10 |
| 43 | Email accounts | `/dashboard/settings/email` | `/api/email/accounts` | Works | 10 |
| 44 | AI settings | `/dashboard/settings/ai` | Browser storage | Works | 10 |
| 45 | Integrations | `/dashboard/settings/integrations` | Several status endpoints | Has a placeholder | 10 |
| 46 | Appearance | `/dashboard/settings/appearance` | Browser storage | Nearly empty | 10 |
| 47 | Security | `/dashboard/settings/security` | `/api/user/*` | Works | 10 |

Also on phones: [all pages at 390 px wide](./screenshots/phone-all-pages.webp).

## Page details

### 1. Landing (`/`)

![Landing](./screenshots/landing.webp)

- **Code:** `src/LandingPage.jsx + 5 tour files`
- **Data comes from:** Static text; contributor wall from `/api/collaborators`
- **State today:** Misleading
- **Problem:** Tours advertise features that do not exist (see 02-real-data-audit). 7 font families, 25 text colours, 18 text sizes. 1.7 MB of images. An intro of about 6-7 s plays first.
- **Becomes:** One honest story: what it does, real product screens, one call to action ([phase 12](./phases/phase-12.md))
- **Measured:** 18 text sizes, 25 text colours, 13 corner sizes, 9 text elements under 12 px, 4 controls under 24 px

### 2. Sign in (`/login`)

![Sign in](./screenshots/login.webp)

- **Code:** `src/pages/LoginDashboard.jsx`
- **Data comes from:** Supabase Auth
- **State today:** Works
- **Problem:** Poppins font used only here and on Welcome; no page heading
- **Becomes:** Same card, shared fonts and buttons, a real heading, password reset link checked ([phase 10](./phases/phase-10.md))
- **Measured:** 3 text sizes, 5 text colours, 5 corner sizes, 0 text elements under 12 px, 2 controls under 24 px

### 3. Welcome (`/welcome`)

![Welcome](./screenshots/welcome.webp)

- **Code:** `src/pages/Welcome.jsx`
- **Data comes from:** Static
- **State today:** Works
- **Problem:** Dark theme that matches nothing else; calls the product "Ledger AI"
- **Becomes:** Folded into landing, or restyled in the shared theme ([phase 12](./phases/phase-12.md))
- **Measured:** 4 text sizes, 5 text colours, 3 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 4. Privacy policy (`/privacy`)

![Privacy policy](./screenshots/privacy.webp)

- **Code:** `src/pages/PrivacyPolicy.jsx`
- **Data comes from:** Static
- **State today:** Works
- **Problem:** Dated August 2026 although the calendar text changed on 23 December 2026; claims "military-grade" encryption
- **Becomes:** Reading layout, correct date, plain claims ([phase 10](./phases/phase-10.md))
- **Measured:** 5 text sizes, 3 text colours, 1 corner sizes, 0 text elements under 12 px, 2 controls under 24 px

### 5. Terms (`/terms`)

![Terms](./screenshots/terms.webp)

- **Code:** `src/pages/TermsOfService.jsx`
- **Data comes from:** Static
- **State today:** Works
- **Problem:** Same layout as privacy
- **Becomes:** Reading layout ([phase 10](./phases/phase-10.md))
- **Measured:** 4 text sizes, 3 text colours, 1 corner sizes, 0 text elements under 12 px, 2 controls under 24 px

### 6. Email preferences (`/unsubscribe`)

![Email preferences](./screenshots/unsubscribe.webp)

- **Code:** `src/pages/UnsubscribeView.jsx`
- **Data comes from:** `/api/email/unsubscribe`
- **State today:** Unstyled
- **Problem:** Top links run together as plain blue text because the page never loads their stylesheet
- **Becomes:** Small branded page with one clear button; no marketing menu ([phase 0](./phases/phase-00.md))
- **Measured:** 3 text sizes, 3 text colours, 1 corner sizes, 0 text elements under 12 px, 5 controls under 24 px

### 7. Public form (`/form/:title/:id`)

![Public form](./screenshots/form.webp)

- **Code:** `src/pages/PublicFormView.jsx`
- **Data comes from:** `/api/forms/:id`
- **State today:** Works
- **Problem:** Submit button is tiny and unstyled; candidates see this page first
- **Becomes:** Full-width branded form, large button, clear confirmation ([phase 7](./phases/phase-07.md))

### 8. Recruiter flow (`/recruiter`)

![Recruiter flow](./screenshots/recruiter.webp)

- **Code:** `src/pages/RecruiterDashboard.jsx`
- **Data comes from:** `/api/recruiter/*`, GitHub public API
- **State today:** Partly working
- **Problem:** "Request Resume" switch does nothing for candidates; preview shows a made-up address; 134 inline styles; dark theme
- **Becomes:** Moves into the dashboard look; every switch works ([phase 11](./phases/phase-11.md))
- **Measured:** 8 text sizes, 8 text colours, 6 corner sizes, 4 text elements under 12 px, 5 controls under 24 px

### 9. Candidate flow (`/candidate-flow`)

![Candidate flow](./screenshots/candidate-flow.webp)

- **Code:** `src/pages/StudentPortal.jsx`
- **Data comes from:** `/api/recruiter/codes/:code`
- **State today:** Works
- **Problem:** No resume upload; dark theme; "Student" wording for every candidate
- **Becomes:** Same form style as the public form ([phase 11](./phases/phase-11.md))
- **Measured:** 4 text sizes, 4 text colours, 3 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 10. CSV analytics (`/analytics`)

![CSV analytics](./screenshots/analytics.webp)

- **Code:** `src/pages/AnalyticsEngine.jsx`
- **Data comes from:** A CSV held in the browser tab
- **State today:** Thin
- **Problem:** Empty unless a CSV was just uploaded on another page; overlaps Recruiting Analysis
- **Becomes:** Merge into Recruiting Analysis ([phase 11](./phases/phase-11.md))
- **Measured:** 4 text sizes, 2 text colours, 1 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 11. Home (`/dashboard`)

![Home](./screenshots/home.webp)

- **Code:** `src/pages/DashboardHome.jsx`
- **Data comes from:** `/api/meetings`
- **State today:** Works
- **Problem:** "Accuracy" is really the average AI confidence; the illustration takes prime space; congratulation card is the loudest thing on screen
- **Becomes:** "What needs me today": one headline number, review list, next meetings ([phase 4](./phases/phase-04.md))
- **Measured:** 9 text sizes, 5 text colours, 5 corner sizes, 0 text elements under 12 px, 3 controls under 24 px

### 12. Command Center (`/dashboard/command-center`)

![Command Center](./screenshots/command-center.webp)

- **Code:** `src/pages/OverviewDashboard.jsx`
- **Data comes from:** `/api/meetings`, `/api/command-center`
- **State today:** Partly working
- **Problem:** "RLS ON" badge is fixed text, not a check; two different "Accuracy" numbers; 70 pieces of text under 12 px; repeats Home
- **Becomes:** Becomes the detail view behind Home; server internals move to an admin panel ([phase 4](./phases/phase-04.md))
- **Measured:** 12 text sizes, 8 text colours, 7 corner sizes, 70 text elements under 12 px, 1 controls under 24 px

### 13. Attribution queue (`/dashboard/attribution`)

![Attribution queue](./screenshots/attribution.webp)

- **Code:** `src/pages/AttributionQueue.jsx`
- **Data comes from:** `/api/meetings`
- **State today:** Works
- **Problem:** Large empty area; no keyboard flow
- **Becomes:** Review list with keyboard shortcuts and undo ([phase 5](./phases/phase-05.md))
- **Measured:** 4 text sizes, 2 text colours, 2 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 14. Live timer (`/dashboard/live-ticker`)

![Live timer](./screenshots/live-ticker.webp)

- **Code:** `src/pages/LiveTicker.jsx`
- **Data comes from:** Browser clock, saves to `/api/meetings`
- **State today:** Works
- **Problem:** Best simple page in the app; needs only polish
- **Becomes:** Full focus view with large tabular digits ([phase 5](./phases/phase-05.md))
- **Measured:** 5 text sizes, 5 text colours, 3 corner sizes, 2 text elements under 12 px, 0 controls under 24 px

### 15. Time budgets (`/dashboard/budgets`)

![Time budgets](./screenshots/budgets.webp)

- **Code:** `src/pages/Budgets.jsx`
- **Data comes from:** `/api/budgets/overview`
- **State today:** Works
- **Problem:** Colour does not show who is close to the limit
- **Becomes:** Sorted by risk, threshold marks at 80% and 100% ([phase 5](./phases/phase-05.md))
- **Measured:** 6 text sizes, 4 text colours, 4 corner sizes, 3 text elements under 12 px, 0 controls under 24 px

### 16. Alerts (`/dashboard/alerts`)

![Alerts](./screenshots/alerts.webp)

- **Code:** `src/AlertsView.jsx`
- **Data comes from:** `/api/alerts`
- **State today:** Works, one defect
- **Problem:** The list is not refreshed when the server returns no alerts (`src/App.jsx`, `fetchAlerts`)
- **Becomes:** Inbox-style list with the action beside each alert ([phase 5](./phases/phase-05.md))
- **Measured:** 5 text sizes, 3 text colours, 2 corner sizes, 1 text elements under 12 px, 0 controls under 24 px

### 17. Calendar (`/dashboard/calendar`)

![Calendar](./screenshots/calendar.webp)

- **Code:** `src/CalendarView.jsx`
- **Data comes from:** `/api/meetings`, Google Calendar
- **State today:** Works
- **Problem:** Google import never tried with a real account; meeting titles are cut to a few letters
- **Becomes:** Week view plus month view; readable titles ([phase 5](./phases/phase-05.md))
- **Measured:** 6 text sizes, 5 text colours, 3 corner sizes, 14 text elements under 12 px, 0 controls under 24 px

### 18. Projects (`/dashboard/projects`)

![Projects](./screenshots/projects.webp)

- **Code:** `src/ProjectsView.jsx`
- **Data comes from:** `/api/projects`, `/api/meetings`
- **State today:** Works
- **Problem:** Cards wrap awkwardly; table and cards repeat each other
- **Becomes:** One table with inline budget bar and a project page ([phase 6](./phases/phase-06.md))
- **Measured:** 6 text sizes, 5 text colours, 4 corner sizes, 8 text elements under 12 px, 3 controls under 24 px

### 19. Teams (`/dashboard/teams`)

![Teams](./screenshots/teams.webp)

- **Code:** `src/TeamsView.jsx`
- **Data comes from:** `/api/team-members`
- **State today:** Typed by hand
- **Problem:** "Meeting hours" is a number the user types, not measured from meetings
- **Becomes:** Hours calculated from meetings the person attended ([phase 6](./phases/phase-06.md))
- **Measured:** 6 text sizes, 5 text colours, 4 corner sizes, 5 text elements under 12 px, 3 controls under 24 px

### 20. Sourcing (`/dashboard/sourcing`)

![Sourcing](./screenshots/sourcing.webp)

- **Code:** `src/SourcingView.jsx`
- **Data comes from:** `/api/candidates`, `/api/submissions`
- **State today:** Works
- **Problem:** Search box unstyled; statistics repeat their own label ("1 Submissions")
- **Becomes:** Pipeline board and list with a candidate side panel ([phase 6](./phases/phase-06.md))
- **Measured:** 8 text sizes, 5 text colours, 4 corner sizes, 13 text elements under 12 px, 1 controls under 24 px

### 21. Meet (`/dashboard/meet`)

![Meet](./screenshots/meet.webp)

- **Code:** `src/MeetView.jsx`
- **Data comes from:** `/api/interviews`, Jitsi
- **State today:** Works
- **Problem:** "1 Scheduled / Scheduled" repetition; PRs #62 and #63 are open on this page
- **Becomes:** Agenda with join button and calendar file ([phase 6](./phases/phase-06.md))
- **Measured:** 9 text sizes, 5 text colours, 4 corner sizes, 8 text elements under 12 px, 0 controls under 24 px

### 22. Student template (`/dashboard/templates/student`)

![Student template](./screenshots/templates_student.webp)

- **Code:** `src/pages/StudentTemplateBuilder.jsx`
- **Data comes from:** `/api/drafts`
- **State today:** Works
- **Problem:** Labels overlap in the preview; the preview is the narrowest column
- **Becomes:** Shared builder, preview first ([phase 7](./phases/phase-07.md))
- **Measured:** 10 text sizes, 7 text colours, 10 corner sizes, 27 text elements under 12 px, 2 controls under 24 px

### 23. Employee template (`/dashboard/templates/employee`)

![Employee template](./screenshots/templates_employee.webp)

- **Code:** `src/pages/EmployeeTemplateBuilder.jsx`
- **Data comes from:** `/api/drafts`
- **State today:** Works
- **Problem:** Chips wrap and switches collide; different tool from Student
- **Becomes:** Same shared builder ([phase 7](./phases/phase-07.md))
- **Measured:** 7 text sizes, 5 text colours, 9 corner sizes, 1 text elements under 12 px, 0 controls under 24 px

### 24. Team template (`/dashboard/templates/team`)

![Team template](./screenshots/templates_team.webp)

- **Code:** `src/pages/TeamTemplateBuilder.jsx`
- **Data comes from:** `/api/drafts`
- **State today:** Works
- **Problem:** Same as Employee; 59 inline styles
- **Becomes:** Same shared builder ([phase 7](./phases/phase-07.md))
- **Measured:** 7 text sizes, 5 text colours, 8 corner sizes, 4 text elements under 12 px, 2 controls under 24 px

### 25. Drafts (`/dashboard/templates/drafts`)

![Drafts](./screenshots/templates_drafts.webp)

- **Code:** `src/pages/DraftsView.jsx`
- **Data comes from:** `/api/drafts`
- **State today:** Works
- **Problem:** Half the page is an empty panel; filter icons have no visible words
- **Becomes:** One "Forms" list with Draft, Scheduled, Live, Ended filters ([phase 7](./phases/phase-07.md))
- **Measured:** 5 text sizes, 4 text colours, 3 corner sizes, 1 text elements under 12 px, 0 controls under 24 px

### 26. Active forms (`/dashboard/templates/active`)

![Active forms](./screenshots/templates_active.webp)

- **Code:** `src/pages/ActiveLinksView.jsx`
- **Data comes from:** `/api/drafts`
- **State today:** Works
- **Problem:** Shows a fake-looking empty form instead of response counts
- **Becomes:** Part of the "Forms" list ([phase 7](./phases/phase-07.md))
- **Measured:** 5 text sizes, 5 text colours, 4 corner sizes, 4 text elements under 12 px, 0 controls under 24 px

### 27. Scheduled forms (`/dashboard/templates/scheduled`)

![Scheduled forms](./screenshots/templates_scheduled.webp)

- **Code:** `src/pages/ScheduledFormsView.jsx`
- **Data comes from:** `/api/drafts/scheduled`
- **State today:** Works
- **Problem:** Empty state has no button
- **Becomes:** Part of the "Forms" list ([phase 7](./phases/phase-07.md))
- **Measured:** 4 text sizes, 2 text colours, 1 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 28. Preview Studio (`/dashboard/templates/studio`)

![Preview Studio](./screenshots/templates_studio.webp)

- **Code:** `src/pages/PreviewStudio.jsx`
- **Data comes from:** `/api/drafts/:id`
- **State today:** Works
- **Problem:** Overlapping labels; 32 pieces of text under 12 px
- **Becomes:** The single builder all templates open in ([phase 7](./phases/phase-07.md))
- **Measured:** 10 text sizes, 7 text colours, 9 corner sizes, 32 text elements under 12 px, 4 controls under 24 px

### 29. Email (`/dashboard/email-automation`)

![Email](./screenshots/email-automation.webp)

- **Code:** `src/EmailAutomationView.jsx`
- **Data comes from:** `/api/email/*`
- **State today:** Works
- **Problem:** Setup is a side card although nothing can be sent without it
- **Becomes:** Guided steps: sender, message, people, review, send ([phase 8](./phases/phase-08.md))
- **Measured:** 4 text sizes, 4 text colours, 3 corner sizes, 1 text elements under 12 px, 2 controls under 24 px

### 30. Email body (`/dashboard/templates/email-body`)

![Email body](./screenshots/templates_email-body.webp)

- **Code:** `src/pages/EmailBodyEditor.jsx`
- **Data comes from:** `/api/email/drafts`
- **State today:** One invented number
- **Problem:** "Personalization" is variables x 15, marked "mock calculation" in the code
- **Becomes:** Real counts only; preview with a real row ([phase 8](./phases/phase-08.md))
- **Measured:** 5 text sizes, 8 text colours, 5 corner sizes, 12 text elements under 12 px, 0 controls under 24 px

### 31. Bulk campaign (`/dashboard/bulk-campaign`)

![Bulk campaign](./screenshots/bulk-campaign.webp)

- **Code:** `src/ExcelCampaignGrid.jsx`
- **Data comes from:** `/api/email/send`
- **State today:** Works
- **Problem:** Overlaps Email; table header falls back to a serif font
- **Becomes:** Becomes the "people" step in Email ([phase 8](./phases/phase-08.md))
- **Measured:** 5 text sizes, 5 text colours, 3 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 32. Roster Studio (`/dashboard/roster-studio`)

![Roster Studio](./screenshots/roster-studio.webp)

- **Code:** `src/LedgerSpreadsheet.jsx`
- **Data comes from:** `/api/spreadsheets`
- **State today:** Partly working
- **Problem:** "Ask AI" only says "coming soon"; the cell box shows "A1:NaN" when opened
- **Becomes:** Working spreadsheet without dead buttons ([phase 8](./phases/phase-08.md))
- **Measured:** 7 text sizes, 10 text colours, 5 corner sizes, 0 text elements under 12 px, 1 controls under 24 px

### 33. Files (`/dashboard/files`)

![Files](./screenshots/files.webp)

- **Code:** `src/FilesView.jsx`
- **Data comes from:** `/api/spreadsheets/metadata`
- **State today:** Works
- **Problem:** Indigo buttons used on no other page
- **Becomes:** Shared list and buttons ([phase 8](./phases/phase-08.md))
- **Measured:** 7 text sizes, 5 text colours, 6 corner sizes, 2 text elements under 12 px, 0 controls under 24 px

### 34. Sent (`/dashboard/sent`)

![Sent](./screenshots/sent.webp)

- **Code:** `src/pages/SentView.jsx`
- **Data comes from:** `/api/email/campaigns`
- **State today:** Works
- **Problem:** Empty state has no next step
- **Becomes:** Delivery table with retry ([phase 8](./phases/phase-08.md))
- **Measured:** 4 text sizes, 3 text colours, 2 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 35. Schedule (`/dashboard/schedule`)

![Schedule](./screenshots/schedule.webp)

- **Code:** `src/pages/ScheduleView.jsx`
- **Data comes from:** `/api/email/scheduled`
- **State today:** Works
- **Problem:** Empty state describes a path instead of linking to it
- **Becomes:** Timeline with cancel and edit ([phase 8](./phases/phase-08.md))
- **Measured:** 5 text sizes, 3 text colours, 2 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 36. Recruiting analysis (`/dashboard/analysis`)

![Recruiting analysis](./screenshots/analysis.webp)

- **Code:** `src/AnalysisView.jsx`
- **Data comes from:** `/api/analysis/recruiting`
- **State today:** Works
- **Problem:** Empty stages take most of the chart
- **Becomes:** Funnel with conversion between stages ([phase 9](./phases/phase-09.md))
- **Measured:** 4 text sizes, 2 text colours, 1 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 37. Template analytics (`/dashboard/template-analytics`)

![Template analytics](./screenshots/template-analytics.webp)

- **Code:** `src/pages/AnalyticsPage.jsx`
- **Data comes from:** `/api/analytics/*`
- **State today:** Works
- **Problem:** Blue palette used on no other page; four button styles in one row
- **Becomes:** Shared charts and one toolbar ([phase 9](./phases/phase-09.md))
- **Measured:** 6 text sizes, 7 text colours, 4 corner sizes, 2 text elements under 12 px, 0 controls under 24 px

### 38. Reports (`/dashboard/reports`)

![Reports](./screenshots/reports.webp)

- **Code:** `src/ReportsView.jsx`
- **Data comes from:** `/api/meetings`
- **State today:** Works
- **Problem:** Chart colours do not match other pages
- **Becomes:** Printable report with a written summary ([phase 9](./phases/phase-09.md))
- **Measured:** 6 text sizes, 3 text colours, 3 corner sizes, 6 text elements under 12 px, 1 controls under 24 px

### 39. Export (`/dashboard/export`)

![Export](./screenshots/export.webp)

- **Code:** `src/ExportView.jsx`
- **Data comes from:** `/api/export`
- **State today:** Works
- **Problem:** History lasts only for the session
- **Becomes:** Same page, shared parts ([phase 9](./phases/phase-09.md))
- **Measured:** 5 text sizes, 4 text colours, 4 corner sizes, 4 text elements under 12 px, 0 controls under 24 px

### 40. Knowledge base (`/dashboard/knowledge-base`)

![Knowledge base](./screenshots/knowledge-base.webp)

- **Code:** `src/KnowledgeBase.jsx`
- **Data comes from:** `/api/kb/*`
- **State today:** Works, misleading words
- **Problem:** Says "vector registry" but there are no vectors; asks for Slack IDs; titled "Phase 1 Ingestion Engine"
- **Becomes:** Ask first, sources beside the answer, simple upload ([phase 9](./phases/phase-09.md))
- **Measured:** 7 text sizes, 3 text colours, 3 corner sizes, 1 text elements under 12 px, 1 controls under 24 px

### 41. Profile (`/dashboard/settings/profile`)

![Profile](./screenshots/settings_profile.webp)

- **Code:** `src/settings/ProfileSection.jsx`
- **Data comes from:** `/api/user/profile`
- **State today:** Works
- **Problem:** No page heading; example surname looks like data
- **Becomes:** Shared settings layout ([phase 10](./phases/phase-10.md))
- **Measured:** 4 text sizes, 4 text colours, 2 corner sizes, 2 text elements under 12 px, 0 controls under 24 px

### 42. Departments (`/dashboard/settings/departments`)

![Departments](./screenshots/settings_departments.webp)

- **Code:** `src/settings/DepartmentsSection.jsx`
- **Data comes from:** `/api/user/departments`
- **State today:** Works
- **Problem:** Needs a separate Save click
- **Becomes:** Saves as you go, with undo ([phase 10](./phases/phase-10.md))
- **Measured:** 3 text sizes, 3 text colours, 3 corner sizes, 0 text elements under 12 px, 3 controls under 24 px

### 43. Email accounts (`/dashboard/settings/email`)

![Email accounts](./screenshots/settings_email.webp)

- **Code:** `src/settings/EmailSection.jsx`
- **Data comes from:** `/api/email/accounts`
- **State today:** Works
- **Problem:** Real sending not yet tested on the live site
- **Becomes:** Guided setup with a test email ([phase 10](./phases/phase-10.md))
- **Measured:** 3 text sizes, 3 text colours, 2 corner sizes, 0 text elements under 12 px, 0 controls under 24 px

### 44. AI settings (`/dashboard/settings/ai`)

![AI settings](./screenshots/settings_ai.webp)

- **Code:** `src/settings/AISection.jsx`
- **Data comes from:** Browser storage
- **State today:** Works
- **Problem:** "GenAI Client Keys" wording
- **Becomes:** Plain words, a "Test key" button ([phase 10](./phases/phase-10.md))
- **Measured:** 4 text sizes, 4 text colours, 3 corner sizes, 2 text elements under 12 px, 1 controls under 24 px

### 45. Integrations (`/dashboard/settings/integrations`)

![Integrations](./screenshots/settings_integrations.webp)

- **Code:** `src/settings/IntegrationsSection.jsx`
- **Data comes from:** Several status endpoints
- **State today:** Has a placeholder
- **Problem:** "More Integrations - Coming Soon" card has nothing behind it; Cloudinary is server detail
- **Becomes:** Only real connections, each with a status and last sync ([phase 10](./phases/phase-10.md))
- **Measured:** 4 text sizes, 3 text colours, 3 corner sizes, 6 text elements under 12 px, 0 controls under 24 px

### 46. Appearance (`/dashboard/settings/appearance`)

![Appearance](./screenshots/settings_appearance.webp)

- **Code:** `src/settings/AppearanceSection.jsx`
- **Data comes from:** Browser storage
- **State today:** Nearly empty
- **Problem:** Only a Demo mode switch
- **Becomes:** Theme, density and reduced motion ([phase 10](./phases/phase-10.md))
- **Measured:** 4 text sizes, 2 text colours, 1 corner sizes, 1 text elements under 12 px, 0 controls under 24 px

### 47. Security (`/dashboard/settings/security`)

![Security](./screenshots/settings_security.webp)

- **Code:** `src/settings/SecuritySection.jsx`
- **Data comes from:** `/api/user/*`
- **State today:** Works
- **Problem:** Three dangerous actions look alike
- **Becomes:** Clear steps, data export beside deletion ([phase 10](./phases/phase-10.md))
- **Measured:** 4 text sizes, 5 text colours, 2 corner sizes, 4 text elements under 12 px, 3 controls under 24 px


---
[Back to the plan index](./README.md)
