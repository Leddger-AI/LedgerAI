# Phase 14: Real accounts and launch

**Goal:** Prove it with real services, then show it.

**Status:** the part that needs no account is live since 25 December 2026 ([pull request 93](https://github.com/Leddger-AI/LedgerAI/pull/93)). The live checklist waits for the owner.

## Research behind it

- [Linear redesign, part 2](https://linear.app/now/how-we-redesigned-the-linear-ui): Release gradually and keep watching.
- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): First use decides whether people stay.
- [Render, do apps sleep](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts): A free service sleeps after 15 minutes without visitors and needs about a minute to wake up.
- [Render, platforms with a free tier](https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026): 750 free hours a month for all services together. One service that never sleeps uses up to 744.
- [NN/g, progress indicators](https://www.nngroup.com/articles/progress-indicators/): Whoever waits longer than 10 seconds needs to know why and how long. Moving grey lines are not enough.
- [NN/g, portfolios](https://www.nngroup.com/articles/ux-design-portfolios/): People who hire want to see the problem, the decisions, the detours and the result, not only finished screens.

## Work

- [ ] On the live site with the owner's own accounts: Google and GitHub sign-in, one email, Drive export, Calendar import, avatar upload
- [ ] Enter the owner's own real projects and meetings, so the live demo contains no invented data
- [ ] Walk through every page in the [test checklist](../06-testing-and-verification.md)
- [x] Reduce the first-visit delay of the free server, or explain it on screen
- [x] Write a one-page [case study](../case-study.md) with before and after pictures for job applications

## Done when

- [ ] Every page is ticked with date and evidence
- [x] No open item in [02](../02-real-data-audit.md)

## Tests

- All automated tests
- Live checklist completed by the owner
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Needs the owner at the keyboard: real logins cannot be done for them.

## Results

Checked on 25 December 2026 on this project's local test setup, with stand-ins for Google and Supabase.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 462 pass, one of them failed twice on GitHub | 462 pass |
| Browser tests | 169 pass | 171 pass |
| Lint | 0 errors, 10 warnings | 0 errors, 10 warnings |

**The server that sleeps**

- The sign-in page and the page for an application code now wake it, as the front page already did. Typing an address and a password then uses up part of the wait.
- Whoever still waits longer than 4 seconds reads why, on every dashboard page ([picture](../screenshots/phase-14-waking.webp)). If the server answered in the last 14 minutes it is awake, only busy, and the notice stays away (`src/utils/server.js`).
- One wake-up was measured on the live site: 24 seconds.

**Kept awake since 25 December 2026.** While the server slept, emails, forms and reports planned for a time went out late, and Google Calendar was not read. Now a free job on [cron-job.org](https://cron-job.org/faq/), in the owner's account, opens `/api/awake` every 10 minutes. Before the job had run, the server needed 12 seconds to answer. Later it was left alone for 23 minutes, twice, and answered in 0.5 and 0.7 seconds.

- This uses up to 744 of Render's 750 free hours a month. A second free service in the same Render workspace would use up the rest, and then Render stops all of them until the next month.
- If the job stops, nothing breaks: the server sleeps again, and the notice above explains the wait.

**Recruiting numbers could miss a move.** A backend test failed on `main` after two merges. The server answered before a candidate's move was in the history, and the recruiting numbers are counted from that history. If the server had stopped in that moment, the move would have been missing for good. Now it is stored first. The test uses a slow database on purpose, so it would find this again.

**How the tests were tested:** three mistakes made on purpose in the notice and the waking, and the old order of storing. All were found.

**Still open, for the owner**

- The [live checklist](../06-testing-and-verification.md) with real accounts
- See one planned email arrive on time
- A run with a real screen reader


---
[Back to the plan index](../README.md)
