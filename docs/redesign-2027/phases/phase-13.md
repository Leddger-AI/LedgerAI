# Phase 13: Motion, speed and accessibility

**Goal:** Finish the details everywhere.

**Status:** live since 24 December 2026 ([pull request 92](https://github.com/Leddger-AI/LedgerAI/pull/92))

## Research behind it

- [Web Vitals](https://web.dev/articles/vitals): 2.5 s, 200 ms and 0.1.
- [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html): 24 x 24 px controls.
- [Apple Design Awards 2026](https://developer.apple.com/design/awards/): Interaction awards reward clarity, not quantity.
- [Nielsen Norman Group, duration of animations](https://www.nngroup.com/articles/animation-duration/): Most belong between 100 and 400 ms, and should start fast and end slowly. From 500 ms on they feel slow. So feedback takes 120 ms, panels and lists take 200 ms, and the curve in `--ease` now starts at once.
- [web.dev, Interaction to Next Paint](https://web.dev/articles/inp) and [Total Blocking Time](https://web.dev/articles/tbt): A test that only loads a page cannot measure how it reacts to people. So the speed test here also taps and types.
- [What is new in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/): The place where the keyboard is must not be hidden behind something else (2.4.11), and controls need 24 x 24 px or enough room around them (2.5.8).
- [WebAIM, screen reader survey 10](https://webaim.org/projects/screenreadersurvey10/) (2024): 71.6% look for information on a long page through its headings. So every page has one main heading, and important news on a page gets a heading too.

What was looked for and not found: a study on hidden scrollbars. LedgerAI hid all of them. Showing thin ones again is our own choice, for people without a wheel or touchpad.

## Work

- [x] Small consistent motion for panels, lists and saves; none with reduced motion
- [x] One small celebration when the review queue is empty
- [x] Load charts, the spreadsheet and the Excel reader only where used
- [x] Remove old variables, unused CSS and unused packages
- [x] Manual keyboard and screen reader pass through the five main journeys

## Done when

- [x] Web Vitals targets met on Home, Sourcing, public form and landing
- [x] Under 100 inline styles left

## Tests

- Speed limits added to CI
- Accessibility test on every page at phone and laptop sizes
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Lab speed is not real-user speed. Say which one is reported.

## Results

Checked on 24 December 2026 on this project's local test setup, with stand-ins for Google and Supabase.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 462 pass | 462 pass |
| Browser tests | 159 pass | 169 pass |
| Lint | 0 errors, 10 warnings | 0 errors, 10 warnings, and one more check |
| Inline styles | 34 | 19, all with values that are only known when the page runs |

Screenshots: [the empty queue](../screenshots/phase-13-queue-empty.webp), [phone, table and email preferences](../screenshots/phase-13-phone-and-tables.webp), [pages with their scrollbars](../screenshots/phase-13-pages.webp).

### Speed

**This is lab speed, not the speed of real visitors.** A simulated phone: 1.6 Mbit/s, 150 ms delay, processor four times slower. The API runs on the same machine. On the live site it is farther away, and it needs up to a minute when it was asleep. Three runs, the slowest one counts. Example workspace with 80 meetings and 17 candidates.

| Page | Largest content, before | After | Goal | Reaction to a tap or key | Goal | Layout shift | Goal |
|:--|--:|--:|--:|--:|--:|--:|--:|
| Landing | 1.4 s | 1.4 s | 2.5 s | 16 ms | 200 ms | 0.000 | 0.1 |
| Today | 2.4 s | 2.4 s | 2.5 s | 48 ms | 200 ms | 0.000 | 0.1 |
| Sourcing | 3.0 s | 2.2 s | 2.5 s | 40 ms | 200 ms | 0.005 | 0.1 |
| Public form | 1.8 s | 1.6 s | 2.5 s | 40 ms | 200 ms | 0.000 | 0.1 |

Today is close to the limit. Its largest text needs the meetings, and those come after the sign-in is known. Between runs it was 2.1 to 2.5 s.

| JavaScript on opening the page | Before | After |
|:--|--:|--:|
| Landing | 149 KB | 119 KB |
| Today | 153 KB | 124 KB |
| Sourcing | 312 KB | 141 KB |
| Public form | 161 KB | 132 KB |

**The live front page after the merge**, on the same simulated phone: largest content after 1.6 s, layout shift 0, 252 KB. Three runs, the slowest one counts. Before this phase it was 1.9 s and 281 KB. The pages behind the sign-in were not measured on the live site.

What made the difference:

- **Excel code:** Sourcing, Email and Files loaded all of it to share one small function. Now it loads when somebody downloads or opens a file.
- **Sign-in code:** LedgerAI used the whole Supabase library (58 KB) but only its sign-in part (25 KB). Now it loads that part, `@supabase/auth-js`, in the same version and with the same settings. A sign-in from the old version was opened with the new one and stayed signed in.
- **Page code:** Today and the time pages asked for their own code only after the meetings had arrived. Now both are asked for at the same time (`src/app/pageCode.js`).

**Limits that stop a change** (part of every pull request):

- `scripts/size-limits.mjs`: the build stops when a page downloads more code than its limit. 130 KB for the start, 32 KB for a page, more for the spreadsheet, the email editor and the form builder.
- `e2e/speed.spec.js`: the three goals on the four pages, with taps and typing. A page passes when one of three runs is good, because other work on a machine makes a run slower but never faster.

### Motion

- **Lists** (`src/ui/useMoves.js`): when one row goes, comes or changes place, the others move there in 200 ms instead of jumping. In all tables, the queue, alerts, interviews, and on the board, where a card moves to its new column.
- **Buttons** show a press at once, also under a finger. **"Saving" and "Saved"** change softly.
- **The queue:** whoever empties it sees a tick with a short burst, how many meetings they settled, and how many hours now count for the right project. It comes once and only after own work. Somebody who opens an empty queue sees the plain text.
- **Less motion**, on the device or under Appearance: nothing moves. Only the sign for loading still turns, slowly.
- **Left out on purpose:** panels that slide away again, bars that grow, pages that fade in. They would only make people wait.

### Keyboard and screen reader

Five journeys, now also a test without a mouse (`e2e/keyboard.spec.js`): signing in and finding a page; emptying the queue; making, publishing and answering a form; moving a candidate and writing a note; preparing an email up to the review. At every stop the test checks that the keyboard's place can be seen and is not covered.

**Found and corrected:**

- After moving a candidate to another column and closing the panel, the keyboard started again at the top of the page. Now it is on the card.
- A long email preview took the keyboard without showing it. Short previews are skipped now.
- The calendar button inside a date field did not show that the keyboard was on it.
- Wide tables on a phone could not be scrolled with the keyboard.
- Two meetings with the same title had buttons with the same name. Now the date is part of it.
- In the queue, Z right after a decision did nothing until the server had answered. Now it waits for the answer.
- The bars of 12 weeks were 22 px wide on a phone of 360 px. Now they have 24.
- The spreadsheet called itself a second main part of the page.

**What this does not prove:** no real screen reader was used, because this test machine has none. What was read is the list of names, roles and headings that the browser hands to a screen reader. Somebody should go through the five journeys once with VoiceOver, NVDA or TalkBack.

All pages are now checked with axe (WCAG 2.2 A and AA) at laptop size (1280 px) and phone size (375 px). The same check was run once by hand on all pages with the example workspace at 1280 and 360 px.

### Removed

- `src/App.css`, all older names for colours, 22 colours, shadows and sizes nobody used, and unused styles
- The packages `react-is`, `@dnd-kit/utilities` and `@supabase/supabase-js` as direct parts of LedgerAI
- The project is now called "ledgerai" in `package.json`, not "reacthackathorn"

`scripts/check-unused.mjs` is part of `npm run lint`. It fails when a colour, a style or a package is not used any more.

**Also corrected:** the page for people who unsubscribe did not look like LedgerAI. It has the same button and does the same.

**How the tests were tested:** 12 mistakes were made on purpose, such as a slow start, Excel code on Sourcing, or a lost place of the keyboard. The first try missed two, so those tests were made stricter. Now all are found.

**Still open**

- A run with a real screen reader, and the speed of real visitors
- `pr_body.md` in the main folder is the text of an old pull request. Nothing uses it.


---
[Back to the plan index](../README.md)
