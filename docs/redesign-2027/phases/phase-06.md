# Phase 6: Projects, team, sourcing and interviews

**Goal:** From candidate to interview in one place, with measured team hours.

**Status:** not started

## Research behind it

- [Ashby](https://www.ashbyhq.com): Pipeline, scheduling and analysis are one flow.
- [Attio](https://attio.com): Open a record beside the list, not on a new page.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Projects](../screenshots/projects.webp) `/dashboard/projects` | Cards wrap awkwardly; table and cards repeat each other | One table with inline budget bar and a project page |
| [Teams](../screenshots/teams.webp) `/dashboard/teams` | "Meeting hours" is a number the user types, not measured from meetings | Hours calculated from meetings the person attended |
| [Sourcing](../screenshots/sourcing.webp) `/dashboard/sourcing` | Search box unstyled; statistics repeat their own label ("1 Submissions") | Pipeline board and list with a candidate side panel |
| [Meet](../screenshots/meet.webp) `/dashboard/meet` | "1 Scheduled / Scheduled" repetition; PRs #62 and #63 are open on this page | Agenda with join button and calendar file |

## Work

- [ ] Projects: one table and a project page with meetings and budget
- [ ] Teams: calculate hours by matching meeting guests to member emails; keep typed hours as a separate, labelled value
- [ ] Sourcing: board and list, with a candidate side panel showing answers, notes, status and interviews
- [ ] Meet: agenda, join button and calendar file; decide on open PRs [#62](https://github.com/Leddger-AI/LedgerAI/pull/62) and [#63](https://github.com/Leddger-AI/LedgerAI/pull/63)

## Done when

- [ ] Team hours equal the sum of matching meetings
- [ ] An interview can be booked from the candidate panel

## Tests

- Backend test for the hours calculation, including guests without an email
- Existing candidate test extended to booking an interview
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Meetings added by hand often have a head count but no emails. Show "not enough data" instead of guessing.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
