# Phase 4: Home and Command Center

**Goal:** Open the app and know what needs you today.

**Status:** not started

## Research behind it

- [Mercury](https://mercury.com): Large figures, small labels.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): Do not compete for attention you have not earned.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Home](../screenshots/home.webp) `/dashboard` | "Accuracy" is really the average AI confidence; the illustration takes prime space; congratulation card is the loudest thing on screen | "What needs me today": one headline number, review list, next meetings |
| [Command Center](../screenshots/command-center.webp) `/dashboard/command-center` | "RLS ON" badge is fixed text, not a check; two different "Accuracy" numbers; 70 pieces of text under 12 px; repeats Home | Becomes the detail view behind Home; server internals move to an admin panel |

## Work

- [ ] Home: person-hours this week, meetings to review, next three meetings, budgets close to their limit
- [ ] Every number opens the records behind it
- [ ] Remove the illustration and congratulation card
- [ ] Command Center becomes "Time overview": trend, by project, by weekday
- [ ] Move request counts and latency to an admin-only panel

## Done when

- [ ] No number appears on both pages with a different value
- [ ] A new account sees three first steps instead of zeros

## Tests

- Backend and page totals compared for the same account
- Empty and filled account screenshots
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

People may miss a removed widget. List every removed item in the pull request.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
