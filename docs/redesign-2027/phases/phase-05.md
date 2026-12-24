# Phase 5: Time pages

**Goal:** Record, sort and limit meeting time without friction.

**Status:** finished on 24 December 2026, except the test with a real Google account; live since the same day ([pull request 84](https://github.com/Leddger-AI/LedgerAI/pull/84))

## Research behind it

- [Toggl](https://toggl.com): Time itself is the picture.
- [Cal.com](https://cal.com): Clear calendar with readable slots.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Attribution queue](../screenshots/attribution.webp) `/dashboard/attribution` | Large empty area; no keyboard flow | Review list with keyboard shortcuts and undo |
| [Live timer](../screenshots/live-ticker.webp) `/dashboard/live-ticker` | Best simple page in the app; needs only polish | Full focus view with large tabular digits |
| [Time budgets](../screenshots/budgets.webp) `/dashboard/budgets` | Colour does not show who is close to the limit | Sorted by risk, threshold marks at 80% and 100% |
| [Alerts](../screenshots/alerts.webp) `/dashboard/alerts` | The list is not refreshed when the server returns no alerts (`src/App.jsx`, `fetchAlerts`) | Inbox-style list with the action beside each alert |
| [Calendar](../screenshots/calendar.webp) `/dashboard/calendar` | Google import never tried with a real account; meeting titles are cut to a few letters | Week view plus month view; readable titles |

## Work

- [x] Attribution: keyboard review (accept, change, split) with undo
- [x] Live timer: focus view with tabular digits; survives a reload
- [x] Budgets: sorted by risk with marks at 80% and 100%
- [x] Alerts: the action sits beside the alert
- [x] Calendar: week and month views, readable titles, drag to create
- [ ] Test the Google Calendar import with a real account (only the owner can do this)

## Done when

- [x] A meeting can go from calendar to project without the mouse
- [x] A reload does not lose a running timer

## Tests

- Existing meeting-budget-alert test extended to the new screens
- New: timer continues after reload
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Google may limit the import to listed test users until it reviews the app.

## Results

Checked on 24 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 391 pass | 396 pass |
| Browser tests | 92 pass | 99 pass |
| Lint | 0 errors, 22 warnings | 0 errors, 22 warnings |

Screenshots: [Calendar before and after](../screenshots/phase-05-calendar.webp), [Attribution queue and Time budgets](../screenshots/phase-05-queue-budgets.webp), [Alerts and Live timer](../screenshots/phase-05-alerts-timer.webp), [phone](../screenshots/phase-05-phone.webp). "Before" and "after" use two different test accounts, so their meetings differ.

**Calendar** (`src/pages/CalendarPage.jsx`): week and month. Drag over free time to create a meeting, or press a day's name. A meeting opens at the side, where its project can be chosen, split or the meeting deleted. A phone shows the week as a list. The day and the view are in the address.

**Attribution queue** (`src/pages/AttributionQueue.jsx`): A accepts, C changes, S splits, Z undoes, the arrow keys move. The keys work only while the keyboard is on this page and not in a field. After a decision the next meeting has the focus.

**Live timer** (`src/pages/LiveTicker.jsx`): one large clock. It is kept in the browser, per account, so it continues after a reload, on other pages and in other tabs. If saving fails, the time is kept.

**Time budgets** (`src/pages/Budgets.jsx`): closest to the limit first. The bar ends at 125%, with marks at 80% and 100%, so going over can be seen. Deleting can be undone.

**Alerts** (`src/pages/AlertsPage.jsx`): one list, with the page that solves the problem beside each alert. Resolving can be undone.

**How it is tested** (`e2e/time.spec.js`): one test takes a meeting from the calendar to a project with key presses only; one runs the timer through reloads, a pause and a failed save. They also pass in the time zones of India and Auckland. Five parts of the code were broken on purpose, and a test failed for each.

**Bugs found and fixed on the way**

- A split was saved but not counted: budgets, alerts, reports and projects gave all the hours to the larger part. Every place now gives each project its share (`server/utils/meetingSplits.js`, `src/app/meetingTime.js`).
- Choosing one project for a split meeting left the old split in place.
- Giving a meeting to a project, or splitting it, never checked the time budget, so no alert came.
- After saving a meeting, the alert it caused could be missing until the next reload.
- A project change that the server refused stayed on screen as if it were saved.
- A timed meeting with a pause got an end time that did not match its length.

**Changed on the server:** `PUT /api/meetings/:id/attribution` accepts `requiresHumanReview: true` to put a meeting back in the queue. `PUT /api/alerts/:id/resolve` accepts `resolved: false`. `GET /api/meetings` includes `split`. No database change is needed.

**Left open, on purpose**

- **Google Calendar with a real account.** The import passes its tests against a stand-in for Google. Google may limit it to listed test users until it reviews the app.
- An existing meeting cannot be edited or moved by dragging. It can be deleted and added again.
- Two or more meetings at the same time share a column, so their titles are shortened. The full title is in the tooltip and in the panel.
- A split has two projects, as before.
- When a project passes 100%, its earlier 80% alert stays open.
- The timer lives in one browser; it does not follow the person to another device.
- Not yet tried by a person using a screen reader or on a real phone.


---
[Back to the plan index](../README.md)
