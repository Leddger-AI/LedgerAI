# 05 — Readiness Scorecard & Roadmap

## 1. Rating scale

| Stars | Meaning |
|:-:|:--|
| ★★★★★ | Ready to ship; verified end to end, including edge cases |
| ★★★★ | Works and verified; small gaps remain |
| ★★★ | Works in part, or only partly verified |
| ★★ | Blocked or not verified |
| ★ | Broken |

Ratings reflect what was **verified**, not what the code is expected to do.

## 2. Scorecard

| # | Feature | Start | After pass 1 | Now | Evidence / remaining gap |
|:-:|:--|:-:|:-:|:-:|:--|
| 1 | Sign-in (email, Google, GitHub, demo) | ★★★ | ★★★ | ★★★ | Email and demo verified; providers enabled and flows start with the localhost return address. **Needs owner:** one real Google sign-in |
| 2 | Home & Command Center | ★★ | ★★★★ | ★★★★ | Hours update live; all widths. Gap: greeting uses email when no name |
| 3 | Calendar | ★★ | ★★★★ | ★★★★ | Saves to account, real today, phone layout. Gap: edit/delete meetings |
| 4 | Time budgets & alerts | ★★ | ★★★★ | ★★★★ | 80/100% verified; migration script ready. Gap: alerts only on meeting add |
| 5 | AI project suggestions | ★★ | ★★★ | ★★★★ | Live 0.7 s; only user projects; tolerant matching |
| 6 | Live timer | ★★ | ★★★ | ★★★★ | Timed and saved through the UI |
| 7 | Projects | ★★ | ★★★★ | ★★★★ | Create, inline budget, matches Time budgets. Gap: delete/archive |
| 8 | Team | ★★ | ★★★★ | ★★★★ | Add/edit/remove. Gap: hours not derived from meetings |
| 9 | Template builders & Preview Studio | ★★★ | ★★★★ | ★★★★ | Draft save; layout at 4 widths. Gap: upload fields |
| 10 | Public form → submission → candidate | ★★★★ | ★★★★ | ★★★★ | Verified logged out. Gap: owner notification email |
| 11 | Sourcing & candidate status | ★★★ | ★★★ | ★★★★ | Status change through the UI persisted |
| 12 | Meet (Jitsi + .ics) | ★★ | ★★★ | ★★★★ | Room created through the UI; time-zone default fixed. Gap: emailed invite |
| 13 | Email campaigns & scheduling | ★★ | ★★ | ★★★ | ~60 automated tests; CI-ready. **Needs owner:** sender address and a test send |
| 14 | Roster Studio | ★★★ | ★★★ | ★★★★ | Cloud save verified; currency button removed |
| 15 | Analytics, reports & export | ★★★ | ★★★★ | ★★★★ | Real numbers, CSV/PDF. Gap: interviews export |
| 16 | Knowledge Base & Q&A | ★★★ | ★★★ | ★★★★ | PDF/DOCX extraction tested; Q&A with citations |
| 17 | Settings (profile, avatar, OTP) | ★★ | ★★ | ★★★★ | Profile save resilient; avatar end to end. Gap: OTP needs email |
| 18 | Google Drive | ★★ | ★★ | ★★★ | Connect link verified (`drive.file` scope). **Needs owner:** consent |
| 19 | Responsive layout | ★ | ★★★★ | ★★★★ | 37 pages × 4 widths clean. Gap: landing and public form not swept |
| 20 | Speed | ★★ | ★★★★ | ★★★★ | 191 KB first load. Gap: Supabase client could load later |
| 21 | Security & operations | ★★ | ★★ | ★★★★ | CORS default, rate limit, crypto RNG, CI, keep-alive, lint 0 errors |
| 22 | Automated tests | ★★★ | ★★★ | ★★★★ | 340 backend tests and 51 browser tests (`npm run test:e2e`), both in CI. Gap: Google, email and AI providers are not exercised |

**Summary:** 19 of 22 at ★★★★. The three below (1, 13, 18) are blocked on owner actions.

## 3. Owner actions to reach ★★★★ everywhere

| # | Action | Unblocks |
|:-:|:--|:--|
| 1 | Run `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS timezone TEXT;` in Supabase | Timezone saving (17) |
| 2 | Supabase → Authentication → URL Configuration: add `http://localhost:5173/**` and the production URL; sign in once with Google | Sign-in (1) |
| 3 | Set `GOOGLE_EMAIL` (and `EMAIL_TRANSPORT=gmail_api` on Render Free), allow one test send | Email (13), OTP (17), invites (12) |
| 4 | Settings → Integrations → Connect Google Drive | Drive (18) |
| 5 | Run the legacy budget migration with the deploy date ([doc 06](./06-operations-runbook.md#3-legacy-budget-migration)) | Correct old budgets (4) |
| 6 | Add the `KEEPALIVE_URL` repository secret | Supabase never pauses (21) |

## 4. Roadmap

### 4.1 Hardening (next)

1. **Browser end-to-end tests** (Playwright): sign-in, add meeting, set budget, form →
   candidate, export; run in CI. Lifts item 22.
2. Edit and delete meetings; delete/archive projects; interviews in Export.
3. Re-run budget alerts when a budget is lowered.
4. Sweep the landing page and public form at all widths.
5. Address the 35 React-compiler lint warnings.

### 4.2 New features that fit the free/open-source direction

| Feature | Value | Builds on |
|:--|:--|:--|
| **Google Drive as storage** (planned phase) | Users own their data | Drive OAuth (`drive.file`), export pipeline |
| Team hours from meetings | Link attendees to members so hours fill in automatically | Meetings, Team |
| Recurring meetings | Weekly syncs create future occurrences; budgets forecast | Calendar, budgets |
| Interview loop automation | Scheduling an interview moves the candidate to "Interview"; completion prompts the next stage | Meet, candidates |
| Candidate campaigns | Pick candidates as an email audience; show per-recipient outcomes | Campaigns, candidates |
| Meeting-load insights | Which projects/teams spend most time in meetings, week over week | Person-hours data |
| Contributor onboarding | Docs site and "good first issue" flow from the contributor wall | Collaborator network |
