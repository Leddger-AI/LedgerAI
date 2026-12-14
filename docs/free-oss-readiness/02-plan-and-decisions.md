# 02 — Plan & Decisions

## 1. Problem statement

> LedgerAI is a free and open-source project. Everyone can use it for free and anyone can
> edit the code and raise a PR. There must be no dollars, money, payments or subscription
> fees. Every page must work at phone, tablet and laptop widths and show the interface
> according to the user's own data — and when there is no data, an empty state that says
> the user hasn't used that page yet, never fake or dummy data. There should be no delay,
> low latency and low RAM usage. In the long run each user's data lives in their own
> connected Google Drive.

## 2. Decisions

Two decisions changed the product itself, so they were confirmed with the owner before
implementation.

### D1 — Track time instead of money

**Options considered**

| Option | Effect |
|:--|:--|
| **Track time (chosen)** | Show meeting hours and person-hours instead of dollars. Budgets become monthly hour budgets. Hourly rates are removed. |
| Remove cost features | Delete Budgets, Live Ticker and all rate/cost views; keep only plain meeting records. |

**Why time:** the analytics stay useful — "this project used 42 person-hours of meetings
this month" answers the same question as "$3,150 of meeting cost" without assigning a
price to anyone's time. Existing data maps exactly: old cost = person-hours × rate.

**Definitions used everywhere**

- **Meeting hours** = duration in minutes ÷ 60
- **Person-hours** = meeting hours × number of attendees (minimum 1)
- **Time budget** = monthly limit on a project's person-hours
- **Budget month** = the current calendar month in **UTC** (same everywhere: overview, alerts, projects)

### D2 — Google Drive storage is a separate phase

Today data lives in Supabase (PostgreSQL) and MongoDB; Drive is only an export target.
Moving storage into each user's Drive changes authentication, every API and sync, so it
gets its own design and PR. This work keeps the data layer and focuses on UI, honesty of
data, layout, speed and production tooling.

### D3 — Smaller decisions made during implementation

| Decision | Reason |
|:--|:--|
| AI may only suggest the user's **own** projects; with none, skip the model call | No invented projects, and no latency spent guessing |
| Keep the contributor-wall API public, but limit it to 5 additions per IP per hour | It is the open-source landing page's "join us" feature; it stores only public GitHub data |
| CORS falls back to `FRONTEND_URL` in production | Safe default without new required configuration |
| Legacy dollar budgets convert as `hours = dollars ÷ owner's rate` with a required cutoff date | Exact conversion; the cutoff stops new hour budgets being converted twice |
| React-compiler lint rules are warnings, not errors | They flag working patterns (fetch on mount); real errors still fail CI |
| Profile save succeeds without the `timezone` column, with a warning | A missing migration should not block saving a name |
| Pin new dependencies to releases ≥3 weeks old | Supply-chain caution (the newest `unpdf` was published the same day) |

## 3. Work plan

The plan was ordered so that the shared foundation (shell, data model) landed first and
every later page could build on it.

| Phase | Work | Outcome measure |
|:-:|:--|:--|
| 1 | Responsive app shell (drawer, bottom tab bar) | Page area uses the full width at 375/768 px |
| 2 | Money → time in the backend (helper, routes, alerts, models) | No money fields in any API response; tests updated |
| 3 | Money → time in every screen | `grep` finds no visible currency |
| 4 | Remove fake data; add honest empty states | Every list starts empty for a new account |
| 5 | Page-level layout fixes | Automated sweep finds no overflow or squashed content at 4 widths |
| 6 | Speed: lazy pages, chunking, intro, sign-in wait | First-load JS measured from the production build |
| 7 | Verification on a real account | Each rebuilt flow completed through the UI |
| 8 | Readiness round: security, CI, lint, KB parsing, settings, migration | Each feature re-rated; ≥ ★★★★ unless blocked by owner action |

## 4. Success criteria

| Criterion | How it is checked |
|:--|:--|
| No money anywhere | Code search for `$` amounts, rates, cost wording; API responses checked for `cost`/`hourlyRate` (tests assert they're absent) |
| No fake data | Every component's initial state is empty; new QA account shows empty states |
| Works at 375, 768, 1024, 1280 px | Automated sweep: no element past the page edge, no page-level sideways scroll, no squashed text columns |
| Fast first load | Size of the JS the production `index.html` loads before any route code |
| Production tooling | CI runs lint, build and tests; tests pass without a local `.env`; keep-alive workflow exists |
| Correctness | All backend tests pass; each rebuilt flow verified through the UI on the QA account |

## 5. Out of scope (tracked in doc 05)

- Moving storage to Google Drive (D2)
- Browser end-to-end tests
- Live email sending (needs the owner's sender configuration)
- Editing/deleting meetings, deleting projects, interview export
