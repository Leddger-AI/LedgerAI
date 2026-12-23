# Phase 5: Time pages

**Goal:** Record, sort and limit meeting time without friction.

**Status:** not started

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

- [ ] Attribution: keyboard review (accept, change, split) with undo
- [ ] Live timer: focus view with tabular digits; survives a reload
- [ ] Budgets: sorted by risk with marks at 80% and 100%
- [ ] Alerts: the action sits beside the alert
- [ ] Calendar: week and month views, readable titles, drag to create
- [ ] Test the Google Calendar import with a real account

## Done when

- [ ] A meeting can go from calendar to project without the mouse
- [ ] A reload does not lose a running timer

## Tests

- Existing meeting-budget-alert test extended to the new screens
- New: timer continues after reload
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Google may limit the import to listed test users until it reviews the app.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
