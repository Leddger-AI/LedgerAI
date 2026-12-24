# Phase 6: Projects, team, sourcing and interviews

**Goal:** From candidate to interview in one place, with measured team hours.

**Status:** live since 24 December 2026, pull request [85](https://github.com/Leddger-AI/LedgerAI/pull/85)

## Research behind it

- [Ashby](https://www.ashbyhq.com): Pipeline, scheduling and analysis are one flow.
- [Attio](https://attio.com): Open a record beside the list, not on a new page.
- [Ashby, scheduling by hand](https://docs.ashbyhq.com/manually-scheduling-interviews): An interview is booked from the candidate's profile.
- [WCAG 2.2, Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements) and [technique G219](https://www.w3.org/WAI/WCAG22/Techniques/general/G219): Whatever can be dragged also needs a way without dragging. Here that is the Status list.
- [Jitsi, sign-in on meet.jit.si](https://jitsi.org/blog/authentication-on-meet-jit-si/): Whoever starts a room must sign in; guests need no account. The page now says so.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Projects](../screenshots/projects.webp) `/dashboard/projects` | Cards wrap awkwardly; table and cards repeat each other | One table with inline budget bar and a project page |
| [Teams](../screenshots/teams.webp) `/dashboard/teams` | "Meeting hours" is a number the user types, not measured from meetings | Hours calculated from meetings the person attended |
| [Sourcing](../screenshots/sourcing.webp) `/dashboard/sourcing` | Search box unstyled; statistics repeat their own label ("1 Submissions") | Pipeline board and list with a candidate side panel |
| [Meet](../screenshots/meet.webp) `/dashboard/meet` | "1 Scheduled / Scheduled" repetition; PRs #62 and #63 are open on this page | Agenda with join button and calendar file |

## Work

- [x] Projects: one table and a project page with meetings and budget
- [x] Teams: calculate hours by matching meeting guests to member emails; keep typed hours as a separate, labelled value
- [x] Sourcing: board and list, with a candidate side panel showing answers, notes, status and interviews
- [x] Meet: agenda, join button and calendar file; decide on open PRs [#62](https://github.com/Leddger-AI/LedgerAI/pull/62) and [#63](https://github.com/Leddger-AI/LedgerAI/pull/63)

## Done when

- [x] Team hours equal the sum of matching meetings
- [x] An interview can be booked from the candidate panel

## Tests

- Backend test for the hours calculation, including guests without an email
- Existing candidate test extended to booking an interview
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Meetings added by hand often have a head count but no emails. Show "not enough data" instead of guessing.

## Results

Checked on 24 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 396 pass | 407 pass |
| Browser tests | 99 pass | 104 pass |
| Lint | 0 errors, 22 warnings | 0 errors, 21 warnings |

Screenshots: [before and after](../screenshots/phase-06-before-after.webp), [details](../screenshots/phase-06-details.webp), [phone](../screenshots/phase-06-phone.webp). "Before" and "after" use two different test accounts, so their data differs.

**Projects** (`src/pages/ProjectsPage.jsx`): one table with the budget bar in it. Each project has a page with its meetings, where it can be edited, renamed or archived, and a meeting moved to another project. A project with meetings cannot be deleted, because its hours would be lost; it can be archived.

**Team** (`src/pages/TeamPage.jsx`, `server/utils/teamHours.js`): hours are the sum of the past meetings that list a member's email. Pressing the number shows those meetings. Names are never matched. Hours typed by hand have their own column. Without an email there is no number. The page says how many meetings list emails at all, and Add meeting in the calendar can tick who was there.

**Sourcing** (`src/pages/SourcingPage.jsx`): a board or a list. Cards can be dragged, or opened to choose a status. The candidate opens beside the list with status, interviews, notes and answers under their questions. Every change of status can be undone. Phones start with the list.

**Interviews** (`src/pages/InterviewsPage.jsx`): interviews to come by day, with Join, calendar file, copy link and cancel. Those that are over ask whether they took place. An interview can be booked here or beside the candidate, which moves a new or screened candidate to Interview.

**How it is tested** (`e2e/hiring.spec.js`, `server/tests/teamAndHiring.test.js`): the browser tests also pass in the time zones of India and Auckland. Five parts of the code were broken on purpose, and a test failed for each.

**Bugs found and fixed on the way**

- Creating a project with the code or name of an existing one silently overwrote it. It is now refused with a message.
- Video room addresses could be guessed from the candidate's name. They now end in 16 random characters. Rooms booked before keep their old address.
- The time in an invitation email was the server's time. It is now the time zone of the person who books.
- A booking said nothing when the invitation could not be sent. It now says so, and why.
- Messages such as "Undo" could not be reached while a dialog was open. An open dialog now shows them itself.

**Changed on the server:** see [the API list](../../backend/api_specs.md). Notes are a new MongoDB collection; they are part of the data export and of deleting an account. No Supabase change is needed.

**Pull requests [62](https://github.com/Leddger-AI/LedgerAI/pull/62) and [63](https://github.com/Leddger-AI/LedgerAI/pull/63):** both change the old Meet page, which is replaced. The menu entry and the clipboard message of 62 are in the new page. 63 has buttons that do nothing yet, which this plan rules out. Recommendation: close both. They belong to another contributor, so the owner decides.

**Left open, on purpose**

- An interview cannot be moved to another time. Cancel it and book again.
- Cancelling does not tell the candidate. The message says so.
- A candidate cannot be deleted one by one, only with the account.
- The page shows the 500 candidates that changed last, and says so.
- Sending an invitation from a real email account was not tried here.
- Not yet tried by a person using a screen reader or on a real phone.

---
[Back to the plan index](../README.md)
