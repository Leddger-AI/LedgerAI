# Making every feature live: audit and plan

22 December 2026. Phases 0 and 1 are done in code; see their status below. Phases 2 to 4 are for review. The summary and feature table describe the product before Phase 0. Screen layout has its own plan: [ui-plan-2026-12-22.md](ui-plan-2026-12-22.md).

## Summary

The email, form and candidate features are mostly real. The feature the product is named for, meeting cost, is not live:

- No calendar is connected. The only way to create a meeting is the Live Ticker.
- The dashboard shows every saved meeting as costing $0, because the `meetings` table has no cost column.
- Projects, Teams, Calendar, Meet, Recruiting Analysis, Export and Bulk Campaign run on sample data or do nothing when you press the button.

Recommended order: fix the confirmed bugs, make meeting cost real, then connect recruiting to it. "What did it cost us to hire this person?" is a question this product could answer because it holds both halves.

## Decisions needed

| # | Decision | Recommendation |
|---|---|---|
| 1 | Main focus: meeting cost, recruiting, or both? | Both, meeting cost first, joined by interview cost and cost per hire |
| 2 | Rust backend: deploy it or retire it? | Retire it. Move its calendar, AI and Knowledge Base features into the Node server. It accepts login tokens without checking their signature, so it must not be deployed as it is |
| 3 | The old `/recruiter-flow`, `/candidate-flow` and `/analytics` pages? | Remove them. Their invites are simulated, and the form builder and Sourcing already replace them |
| 4 | Stay on Render's free plan? | Move to an always-on plan before calendar sync ships. Free services sleep after 15 minutes idle, which delays scheduled email and would delay sync |
| 5 | AI provider for tagging meetings? | Keep Gemini, but change the model. Gemini 2.5 Flash is past its announced shutdown date |

## Feature status

**Live** = real saved data. **Partial** = real, with a gap that matters. **Not live** = sample data or no effect.
This is based on the code plus a local run. Production was not tested (see "Not verified").

| Area | Feature | Status | What is wrong |
|---|---|---|---|
| Home | Home, Command Center | Partial | Meeting costs always read $0 |
| Home | Attribution Queue | Partial | Works, but the project list is fixed in code |
| Home | Live Ticker | Partial | Saves no start time, so its meetings never count toward budgets or trends |
| Home | Budgets | Partial | Uses one flat rate; ignores cost splits and department rates |
| Home | Alerts | Not live | Nothing in the product ever creates an alert |
| Inbox | Email, Body, Sent, Schedule | Live | Large recipient lists can hit the upload limit; the sidebar badge always says 46 |
| Inbox | Roster Studio, Files | Partial | Medium-sized sheets cannot be saved; "Export & Delete" loses data |
| Workspace | Projects | Not live | Sample projects; edits vanish on refresh |
| Workspace | Teams | Not live | Six invented people; edits vanish on refresh |
| Workspace | Calendar | Not live | Fixed to June 2026; new meetings are not saved |
| Workspace | Meet | Not live | Invented interviews and links |
| Workspace | Sourcing | Partial | Changing a candidate's status fails in the browser |
| Workspace | Bulk Campaign | Not live | "Confirm & Launch" only checks the rows; nothing is sent |
| Templates | Builders, Drafts, Preview Studio | Partial | New forms save; editing a saved one fails in the browser |
| Templates | Public forms, Active, Schedule | Live | No resume or photo upload |
| Analytics | Template Analytics, scheduled reports | Live | |
| Analytics | Reports | Partial | Real meetings, but at $0 |
| Analytics | Recruiting Analysis | Not live | Invented funnel (labelled as a sample) |
| Analytics | Export Center | Not live | The button downloads nothing; the history is invented |
| Intelligence | Knowledge Base | Not live | The Node server has no such API; the page falls back to an example document |
| Settings | Profile, Departments, Email, Security | Live | |
| Settings | AI | Not live | The rate and threshold reset on refresh; the API key stays in the browser and nothing uses it |
| Settings | Integrations | Partial | Cloudinary always shows as not connected; there is no calendar connection |

## Confirmed bugs

### Reproduced by running the app

1. **"Export & Delete" loses data.** In Roster Studio it exports the sheet currently open, not the file you picked, then deletes the picked file. I got a blank `FileA.xlsx` and the real FileA was gone. `src/LedgerSpreadsheet.jsx:328`
2. **Edits are blocked by the browser.** The server's cross-origin settings leave out `PATCH`. This breaks candidate status, editing saved forms in all three builders, and Preview Studio autosave. The tests miss it because they do not go through a browser. `server/index.js:91`
3. **Spreadsheets over about 100 KB cannot be saved.** 1,000 cells saved; 2,000 were rejected. A 500-person campaign with four fields each is already 102,116 bytes, right at the limit. `server/index.js:94`
4. **Cloudinary status always fails.** The page calls it without a login token and gets a 401. `src/settings/IntegrationsSection.jsx:45`
5. **A clean install fails.** `npm ci` stops because both lockfiles are out of step with their `package.json` files.

### Found by reading the code

6. **Security codes can be weakened.** Database rules let a signed-in user edit their own one-time-code row, including the attempt counter and lockout. Someone with a stolen session could use this to keep guessing the code that protects account deletion.
7. **"Connect GitHub/Google" runs a new sign-in** instead of linking to the current account, so it can switch the user to a different account.
8. **The data export includes stored email and Drive credentials** (encrypted). They should be left out.
9. **The custom mail server address is not restricted**, so a user could point the server at internal addresses.

### Test and dependency health

- All 269 backend tests pass, but only with an `ENCRYPTION_KEY` set. Without one, 34 fail.
- There are no frontend or browser tests, and no automated checks on GitHub.
- Lint reports 1,815 problems. 1,690 are one configuration mistake: server files are checked as browser code.
- `npm audit` reports 9 vulnerable packages in the frontend (5 high) and 18 in the server (4 critical, 5 high). Most server ones have a direct fix. `xlsx` has none on npm and needs replacing or isolating.

## Work plan

Sizes: S = small, M = medium, L = large. Each phase ships separately and is usable on its own.

### Phase 0: fix what is broken (S)

- Fix bugs 1 to 9, each with a test that fails first.
- Give Live Ticker meetings a start time.
- Remove the fixed "46" badge, and label or hide pages that are not live until their phase lands.
- Fix lint configuration and test setup; update vulnerable packages.
- Add GitHub checks: install, lint, tests, build, and a browser smoke test of every page.

**Done when:** a candidate's status and an edited form survive a refresh; a 5,000-cell sheet saves; Export & Delete downloads the right file; checks pass on GitHub.

**Status, 22 December 2026:** done in code and covered by 297 server tests and 50 browser tests (73 with the layout and accessibility tests added later). The tests for these bugs were run on the old code first and failed there. Still to do outside the code:

- Run `server/otp_challenges_lockdown_migration.sql` once in the Supabase SQL Editor (bug 6).
- Turn on "Allow manual linking" in Supabase Authentication settings (bug 7).
- Push, watch the checks pass on GitHub, and deploy the frontend and server.

`xlsx` still has no fixed npm release. Uploaded files are now read in a separate worker with a 20-second limit, away from the page and the signed-in session.

### Phase 1: real meeting cost (L)

- **Data:** add projects, team members and rates; add cost, source and calendar event ID to meetings. The server calculates the cost and stores the rate used, so later rate changes do not rewrite history.
- **Calendar:** a separate "Connect Google Calendar" step with read-only access. Import recent events, then fetch only changes. Imports never create duplicates; cancelled events are removed.
- **Tagging:** use the user's own projects, not the four fixed names. Keyword rules first, AI second, low confidence goes to the review queue. The AI key stays on the server.
- **Screens:** rebuild Calendar, Projects and Teams on saved data; make budgets respect splits and rates; save the AI settings.
- **Alerts:** create them for budgets near or over the cap, unusually expensive meetings, and failed syncs.

**Done when:** a connected calendar shows the right meetings on the right days, and one meeting's cost matches a hand calculation on every screen that shows it.

**Status, 23 December 2026:** done in code. A browser test connects a stand-in Google Calendar, checks the days in India's time zone, and finds the hand-calculated $214.13 on Calendar, Projects, Budgets, Reports, Home and Command Center. Not yet tried with the real Google Calendar or Gemini. Still to do outside the code:

- Run `server/meeting_cost_migration.sql` in Supabase before deploying the server.
- Set up Google Cloud: [Google Calendar Connect](../connections/03-google-calendar-connect.md).
- Optional: add `GEMINI_API_KEY` to the server for AI tagging.
- Check the privacy policy: it does not yet say that meeting guests' names and emails are stored, or that titles can be sent to Gemini.

### Phase 2: recruiting connected to cost (L)

- Resume and photo uploads on public forms, with private storage, type and size limits.
- Interviews linked to candidates, with a calendar invitation and a real Google Meet link. This replaces the Meet samples.
- Bulk Campaign sends through the existing email system, including its unsubscribe and suppression handling.
- Email selected candidates from Sourcing, with the history on their profile.
- Recruiting Analysis built from recorded status changes, plus interview cost and cost per hire.

**Done when:** one test candidate can apply, be interviewed, emailed and hired, and appears correctly in the funnel with a cost.

### Phase 3: exports and Knowledge Base (M)

- Export Center produces real CSV, XLSX and PDF files with a real history. Drop DOCX unless you need it.
- Knowledge Base moves to the Node server: upload, search, and answers that cite their source. Each user sees only their own documents.
- Remove the Rust backend and the old pages.

### Phase 4: polish (M)

- Moved to [ui-plan-2026-12-22.md](ui-plan-2026-12-22.md): phone layout, keyboard access and visual review.
- Paged lists for large accounts, a smaller first download, and one shared API helper in the frontend.
- Show the intro animation once per session instead of on every full page load.

## New features worth adding

| Rank | Feature | Why it fits | Size | After |
|---|---|---|---|---|
| 1 | Recurring meeting review: yearly cost, attendance, keep/shorten/cancel | Turns the numbers into savings | M | Phase 1 |
| 2 | Cost per hire and per stage | Uses both halves of the product | S | Phase 2 |
| 3 | Weekly email digest: spend, budget risk, items to review | Reuses the existing report scheduler | S | Phase 1 |
| 4 | Interview self-scheduling | A baseline feature in small-team hiring tools [1] | M | Phase 2 |
| 5 | Structured interview scorecards | Also common in those tools [2], and keeps decisions human | M | Phase 2 |
| 6 | Cost and budget check before a meeting is booked | Flowtrace offers cost at invite time [3] | M | Phase 1 |
| 7 | Candidate consent, retention and deletion | India's main data rules apply from May 2027 [4] | M | Phase 2 |
| 8 | Next actions: owner, due date, reminder | Stops candidates being forgotten | S | Phase 2 |
| 9 | Shared workspaces with roles | Needed before teams can use it together; touches every table | L | Phase 2 |

**Not now**

- **AI scoring or ranking of candidates.** The EU treats recruitment AI as high-risk, with obligations from 2 December 2027 [5]. AI can draft text for a person to approve.
- **Outlook, Slack and a browser extension.** Useful later, once Google Calendar is reliable.

Clockwise, a well-known calendar tool, shut down in March 2026 [6]. The replacements covered in those articles focus on scheduling, not cost, though Flowtrace and smaller tools do compete on cost.

## What I need from you

- Answers to the five decisions above.
- **Supabase and Render access** for LedgerAI. The connected accounts only show other projects. I need Supabase for the Phase 0 security fix and Phase 1 tables.
- **Google Cloud:** Calendar API enabled and the read-only scope added. Google must review this scope before the public can use it, and says that typically takes 3 to 5 business days [7]. Test users can connect meanwhile.
- **A Gemini API key**, stored on the server.

## Not verified

- Production behaviour. The live site loads and points at the documented Render server, but this environment cannot reach that server or its database.
- Real Google sign-in, Gmail, Drive and Cloudinary.
- Visual quality. All 37 dashboard pages opened locally without a crash, but without a Supabase database, and the intro animation covered the screenshots.
- Some research comes from vendor pages and store listings. Recheck prices, legal dates and the replacement Gemini model before relying on them.

## Sources

1. [BambooHR: applicant tracking systems](https://www.bamboohr.com/blog/best-applicant-tracking-systems)
2. [100Hires](https://100hires.com/best-applicant-tracking-system-small-business.html) and [Pinpoint](https://pinpointhq.com/ats-for-small-and-mid-size-teams)
3. [Flowtrace: Meeting Cost for Google Calendar](https://chromewebstore.google.com/detail/meeting-cost-for-google-c/bjfhkjgmnlabpopcmgagbdgjfelndpfj)
4. [India Briefing: DPDP deadline](https://india-briefing.com/news/india-dpdp-compliance-gdpr-comparison-45702.html/)
5. [Gibson Dunn: EU AI Act omnibus](https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/)
6. [Aftertone](https://www.aftertone.io/guides/best-clockwise-alternative/) and [Context Cost](https://contextcost.com/clockwise-alternatives)
7. [Google: sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)

Also used: [Gemini deprecations](https://ai.google.dev/gemini-api/docs/deprecations?hl=en), [Google Calendar sync guide](https://developers.google.com/calendar/api/guides/sync), [Render free plan](https://render.com/docs/free).
