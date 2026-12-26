# Phase 12: Landing page

**Goal:** A visitor understands the product in five seconds and sees the real thing.

**Status:** live since 24 December 2026, [pull request 91](https://github.com/Leddger-AI/LedgerAI/pull/91)

## Research behind it

- [Dropbox Brand (CSSDA Website of the Year 2025)](https://brand.dropbox.com): A grid of solid tiles, one idea each.
- [Scout Motors (Awwwards E-commerce of the Year 2025)](https://www.scoutmotors.com): One headline and one action per screen.
- [Lando Norris (Awwwards Site of the Year 2025)](https://landonorris.com): One accent colour, single emphasised words.
- [Cal.com](https://cal.com): Real interface pieces inside the headline.
- [Nielsen Norman Group, homepage principles](https://www.nngroup.com/articles/homepage-design-principles/): Say who you are and what you do instead of a welcome text. So the headline names the two jobs, and Welcome goes.
- [Nielsen Norman Group, scrolling and attention](https://www.nngroup.com/articles/scrolling-and-attention/) (2018): People spent about 57% of their viewing time above the fold and 74% in the first two screens. So the product itself is visible on the first screen.
- [Nielsen Norman Group, illusion of completeness](https://www.nngroup.com/articles/illusion-of-completeness/): Something from below must show at the bottom edge, or people do not scroll. So the picture is cut by the edge of the screen.
- [web.dev, rendering on the web](https://web.dev/articles/rendering-on-the-web) and [client-side rendering](https://web.dev/articles/client-side-rendering-of-html-and-interactivity): A page made when the site is built paints sooner than one made by a script. [Chrome, image priority](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/optimize-image-priority): The largest picture must be found in the page itself, with high priority.
- [LinkedIn, shareable pages](https://www.linkedin.com/help/linkedin/answer/46687): Title, description, address and a picture of at least 1200 x 627 are needed for a good link preview.
- [GitHub, licensing a repository](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) and [Choose a License](https://choosealicense.com/no-permission/): Without a licence nobody may use, change or share the code, even when everybody can read it.

What was looked for and not found: a study that compares screenshots with drawings on a first screen, and a 2026 award for a product page like this one. The choice for real screenshots follows the rule "real or absent" in [04](../04-design-direction.md).

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Landing](../screenshots/landing.webp) `/` | Tours advertise features that do not exist (see 02-real-data-audit). 7 font families, 25 text colours, 18 text sizes. 1.7 MB of images. An intro of about 6-7 s plays first. | One honest story: what it does, real product screens, one call to action |
| [Welcome](../screenshots/welcome.webp) `/welcome` | Dark theme that matches nothing else; calls the product "Ledger AI" | Folded into landing, or restyled in the shared theme |

## Measured before

The live page on 24 December 2026, three runs that differed by at most 0.1 s. Simulated phone: 1.6 Mbit/s, 150 ms delay, processor four times slower.

| | Today | Goal |
|:--|--:|--:|
| Headline can be read | 10.2 s | under 2.5 s |
| All files | 1,804 KB | under 700 KB |
| Pictures | 856 KB | under 300 KB |
| Opening video, loaded and prepared | 653 KB | 0 |

The usual measure, "largest contentful paint", says 3.2 s today. It counts the opening video as content, so the page looks faster in it than it is.

## The draft

[Part 1](../screenshots/phase-12-draft-1.webp), [part 2](../screenshots/phase-12-draft-2.webp), [phone](../screenshots/phase-12-draft-phone.webp). The pictures of the product are real screens of LedgerAI with example data, and the page says so. There is one set for computers (173 KB together) and one for phones (115 KB); a visitor loads one of them.

| Part | What it says | Idea behind it |
|:--|:--|:--|
| First screen | "One ledger for your team's time and hiring." | One promise, one button, the product below it |
| The sum | "A one-hour meeting with six people takes six hours." | The one idea that makes LedgerAI different, shown as a page of a ledger |
| Three jobs | Time, candidates, email | Three facts for each, beside the real screen |
| Private applications | A box to type in. Beside it stands what the server would get | The built page will use the encryption code of the product itself, so it shows the claim instead of only saying it |
| The code | Who built it, with what, and how it is checked | For people who want to look inside |
| End | "Start with this week's meetings." | The same one button |

**Other headlines:** "See where your team's time goes." (clearer, but leaves out hiring) or "Meetings, hiring and email in one honest ledger." (complete, but longer).

**What goes:** the opening animation, the four tours, the wall where visitors add their GitHub name (nobody is on it), the Welcome page, the paper texture, and the videos in `public/`. `/welcome` leads to `/`, and `/security` to the part about private applications.

**Changed on 26 December:** the paper texture is back, now on every public page and in the app. See [menus and texture](../08-menus-and-texture.md).

**Two things people do not see:** the page is made when the site is built, so the text is there before any script. And it wakes the server, which sleeps when nobody uses it, so that signing in does not wait as long.

### Each claim and where it works

| The page says | Page in LedgerAI | Code |
|:--|:--|:--|
| Length times people, for every meeting | Time overview | `server/utils/meetingCost.js` |
| Import from Google Calendar, read only | Calendar, Integrations | `server/utils/googleCalendar.js` (`calendar.events.readonly`) |
| Suggests a project, you decide | Attribution queue | `server/utils/aiClassifier.js` |
| Alert before a project goes over | Time budgets, Alerts | `server/utils/budgetAlerts.js` (at 80% and 100%) |
| Everybody who applies appears on the board | Forms, Sourcing | `server/application_candidate_migration.sql` |
| Video room and calendar invitation | Interviews | `server/utils/icsInvite.js` |
| Where people drop out | Recruiting analysis | `server/utils/recruitingFunnel.js` |
| Columns of a file become personal details | Emails, step People | `src/email/people.js` |
| See the email of any person, send a test | Emails, step Review | `src/email/ReviewStep.jsx` |
| Result for each address, send again | Sent | `src/pages/SentPage.jsx` |
| Encrypted in the browser, one key | Private applications | `src/utils/portalCrypto.js` |
| More than 600 tests on every change | GitHub Actions | `.github/workflows/ci.yml` (462 and 151 on 24 December 2026) |

### What the owner decided

Text and layout are approved, with "the code is public" instead of "open source" (24 December 2026).

## Work

- [x] Remove the opening animation; the headline is there at once
- [x] New order: promise, real product view, three jobs (time, hiring, email), how encryption works, the code, start
- [x] Product views are the real components with clearly labelled example data, or real screenshots
- [x] Remove the four tours, the unused images and the scroll effects that hide text
- [x] Fold Welcome into this page
- [x] Add a page description and a share image

## Done when

- [x] Main content visible within 2.5 s on a mid-range phone
- [x] Under 300 KB of images
- [x] Each claim links to a working feature

## Tests

- Speed measured before and after, three runs each
- All text is present with animations off
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

This is the page employers see first. The owner approves the text and layout before it is built.

## Results

Checked on 24 December 2026 on this project's local test setup, with stand-ins for Google and Supabase.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 462 pass | 462 pass (two went with the wall, two are new) |
| Browser tests | 151 pass | 159 pass |
| Lint | 0 errors, 10 warnings | 0 errors, 10 warnings |

Screenshots: [before and after](../screenshots/phase-12-before-after.webp), [the page](../screenshots/phase-12-page.webp), [phone](../screenshots/phase-12-phone.webp).

### Measured after

The same simulated phone on the live site after the merge, three runs. The slowest one counts.

| | Before | After | Goal |
|:--|--:|--:|--:|
| Headline can be read | 10.2 s | 0.9 s | under 2.5 s |
| Largest picture on the first screen | not measured | 1.9 s | under 2.5 s |
| Files on opening the page | 1,804 KB | 281 KB | under 700 KB |
| Pictures on opening the page | 856 KB | 43 KB | under 300 KB |

Whoever reads to the end loads three more pictures. A browser test keeps all of them together under 300 KB.

**How it is there so early** (`scripts/prerender.mjs`, `src/landing/prerender.jsx`): the build writes the page as HTML into `index.html`, and React takes it over. All other addresses get `app.html`, the empty page the app draws into (`public/_redirects`). When the page cannot be written, the build stops instead of publishing an empty one.

**Somebody who is signed in** goes straight to the dashboard and does not see the front page flash up.

**The box to type in** (`src/landing/SealedText.jsx`) uses `src/utils/portalCrypto.js`, the encryption of the real applications. Nothing that is typed is sent.

**Link previews:** the page has a title, a description and a picture of 1200 x 630. Forms and other pages do not use them, so a form link does not look like an advertisement.

**One text differs from the draft:** "Know what arrived" is now "Know what was sent". LedgerAI knows whether a mail server took an email, not whether it reached the inbox.

**How it is tested** (`e2e/landing.spec.js`): the page without any script; the takeover by React; signed in, session ended and signed out; every link; old addresses; the box and what leaves the browser; size and shape of the pictures; the link preview; contrast, names and width at three sizes. Twelve parts were broken on purpose, and tests failed for each.

**Removed on purpose**

- The opening animation, four tours, the Welcome page, the moving menu, the paper texture, all videos in `public/` and the package framer-motion
- The wall for GitHub names, with its public address on the server (`/api/collaborators`) and the package `@octokit/rest`. The collection in the database is left alone; the live wall was empty.
- Two old copies of the landing page and an old logo in the main folder

**Also corrected:** the logo has 9 KB instead of 45 KB, and `site.webmanifest` no longer calls LedgerAI "Next-Gen HR Cost Intelligence" or points to a picture that does not exist.

**New pictures:** they are screens of the local test setup with example projects, meetings and candidates, 1280 px and 390 px wide at double sharpness. When one of these pages changes much, its picture in `public/landing/` has to be taken again.

**Still open**

- The README on GitHub still describes an older product with meeting costs in money. The front page now sends people there.
- The third name under "Built by" is a GitHub name, because the full name is not in the history of the code.
- The code has no licence, so others may read it but not use it.


---
[Back to the plan index](../README.md)
