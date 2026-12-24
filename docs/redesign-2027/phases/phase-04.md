# Phase 4: Home and Command Center

**Goal:** Open the app and know what needs you today.

**Status:** finished on 24 December 2026; live since the same day ([pull request 83](https://github.com/Leddger-AI/LedgerAI/pull/83))

## Research behind it

- [Mercury](https://mercury.com): Large figures, small labels.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): Do not compete for attention you have not earned.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Home](../screenshots/home.webp) `/dashboard` | "Accuracy" is really the average AI confidence; the illustration takes prime space; congratulation card is the loudest thing on screen | "What needs me today": one headline number, review list, next meetings |
| [Command Center](../screenshots/command-center.webp) `/dashboard/command-center` | "RLS ON" badge is fixed text, not a check; two different "Accuracy" numbers; 70 pieces of text under 12 px; repeats Home | Becomes the detail view behind Home; server internals move to an admin panel |

## Work

- [x] Home: person-hours this week, meetings to review, next three meetings, budgets close to their limit
- [x] Every number opens the records behind it
- [x] Remove the illustration and congratulation card
- [x] Command Center becomes "Time overview": trend, by project, by weekday
- [x] Move request counts and latency to an admin-only panel

## Done when

- [x] No number appears on both pages with a different value
- [x] A new account sees three first steps instead of zeros

## Tests

- Backend and page totals compared for the same account
- Empty and filled account screenshots
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

People may miss a removed widget. List every removed item in the pull request.

## Results

Checked on 24 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Code of the two pages and their styles | about 1,320 lines | 500 lines, with the shared counting |
| Backend tests | 387 pass | 391 pass |
| Browser tests | 87 pass | 92 pass |

Screenshots: [Today before and after](../screenshots/phase-04-today.webp), [Time overview before and after](../screenshots/phase-04-time-overview.webp), [phone: new account, Today, Time overview](../screenshots/phase-04-phone.webp).

**Today** (`src/pages/TodayPage.jsx`): person-hours this week as the one large number, meetings to review, the next three meetings, and budgets at 80% or more. 80% is also where the server sends its alert. A new account sees three steps, and a finished step is ticked from the person's real data.

**Time overview** (`src/pages/TimeOverview.jsx`): this week, 4 weeks, 12 weeks or all meetings; hours per week, project and weekday. Every number and bar opens the list of meetings it was counted from, and each day opens in the calendar. The choice is in the address, so it can be bookmarked.

**One way of counting** (`src/app/meetingTime.js`): both pages use the same functions. Weeks start on Monday in the person's own time zone. The budget numbers come from the server, which counts a month in UTC, as the Time budgets page does.

**How "no number differs" is tested.** A browser test adds meetings around the edges of the week, adds up the server's answer, and compares it with Today, with Time overview and with the list. It also passes in the time zones of India, Los Angeles and Auckland. It fails when the counting is broken on purpose.

**Server status** (`/dashboard/settings/server`): the request counts and answer times moved here. Only the addresses in `ADMIN_EMAILS` on the server can read them. Nobody can until that is set.

**Bugs found and fixed on the way**

- Any signed-in person could read the latest requests of everybody on the server, with their addresses. The server now refuses all three of those addresses to anyone who is not an admin.
- "Meetings" on Today showed the first three in the list, not the next three.
- "Person-hours this month" on the Command Center used the hours of all time when the server did not answer.
- Its trend showed "no data" next to a drawn curve, and the "anomalies" and "accuracy" numbers were the AI's own confidence under other names.

**Removed**

| Was on | Removed | Where it is now |
|:--|:--|:--|
| Home | Greeting, illustration, congratulation card with "View Profile" | Gone; the profile is at the bottom of the menu |
| Home | Bell | Alerts in the menu |
| Home | "AI confidence" and share of attributed meetings | Gone; the review list shows what is left to do |
| Home | Time by project, chart | Time overview |
| Command Center | Date, "Show my Tasks", help and microphone buttons | Today, and Knowledge base in the menu |
| Command Center | Reviewed %, AI confidence, anomalies | Gone |
| Command Center | Active days | By weekday, and the calendar |
| Command Center | Activity search and filters | The list under Time overview; project search is Ctrl or Cmd + K |
| Command Center | Open roles, sender verification, security card | Drafts, Email accounts and Security in the menu |
| Command Center | Request counts and latest requests | Server status, for the admin |
| Command Center | "Run Multi-Domain Research" | Gone from the screen; the server address stays, for the admin |

**Left open, on purpose**

- Interviews are not in "Next meetings"; they are on the Interviews page until phase 6.
- Saving many meetings at the very same moment can create the same budget alert more than once. It happened only when a script saved 60 at once.
- Not yet tried by a person using a screen reader or on a real phone.


---
[Back to the plan index](../README.md)
