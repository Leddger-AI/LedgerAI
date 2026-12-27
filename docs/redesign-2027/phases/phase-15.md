# Phase 15: A front page that shows LedgerAI at work

**Goal:** A visitor sees the main features happen, in a page that could belong to no other product.

**Status:** built on 26 December 2026 after the owner had seen the plan. On https://leddger-ai.pages.dev since 26 December 2026.

## Why the present page is not enough

The owner found it plain, without movement, and "like a copy of ZYNC", their other project. A comparison of both live pages confirms it: the same order (big headline, one line, two buttons, a picture of the app rising from below, then blocks with features). Many software pages use this order.

[Phase 12](./phase-12.md) replaced the older page, which had moving tours, with still pictures of the app. The tours showed features that did not exist, so they had to change; but taking all movement out was too much.

## What the owner asked for

- Show how the main features work, with movement
- No pictures of the app after signing in
- Unique, not like ZYNC
- The colours stay exactly as they are

## What the owner decided after seeing the plan

- The notebook must not look like the background. It has a **black cloth cover, orange page edges and smooth white pages**; only the wall has the paper grain.
- "Even we can't read it" is shown as it happens: the visitor's own message is locked, arrives at us, is opened by us and stays unreadable.
- One more scene that is unlike the others: the **hourglass**.
- "Built by us" shows seven people, all the same size. The owner gave the roles.
- That LedgerAI is free and its code is public is said on the first screen too.

## References

Each page was opened in a browser on 26 December 2026. The library names were found in the code the pages load.

| Page | What it does | What we take | Built with |
|:--|:--|:--|:--|
| [Stripe Press](https://press.stripe.com) | Books in 3D float and turn as you scroll | The book as the main figure | three.js |
| [Clipo](https://clipo.one) | One strip of paper runs through rollers and down the whole page | One paper story from top to bottom | three.js, Blender |
| [Granola](https://www.granola.ai) | Rough notes turn into finished ones while you watch | A page that writes itself | GSAP, Motion |
| [Cursor](https://cursor.com) | Small windows do real work, step by step | The feature works while you watch | Motion, video |
| [Clay](https://www.clay.com) | Balls roll through a machine made of clay | One thing travels through the whole scene | GSAP, Lottie, video |
| [Resend](https://resend.com) | One turning 3D object beside the headline | One strong object instead of many effects | three.js, Spline |

Also looked at: [Attio](https://attio.com), [Claude Code](https://claude.com/product/claude-code), [Antigravity](https://antigravity.google), [Linear](https://linear.app), [Family](https://family.co), [Dribbble](https://dribbble.com/search/landing-page-animation), [Godly](https://godly.website).

Not seen: the owner's Brave bookmarks (they are only on the owner's computer), Awwwards (it did not load here) and Pinterest's results (they need an account).

How such a page is made: [Clipo's own description](https://tympanus.net/codrops/2026/12/23/clipo/). Its first scene weighs 63 KB because the browser builds the shapes from a short recipe, and one drawing area serves all scenes. We take ideas from these pages, never their pictures, texts or code.

## What is on the page

![Storyboard with six scenes, from before the building](../screenshots/phase-15-storyboard.webp)

The storyboard is the first sketch. The notebook became black after it, and the hourglass was added.

| Scene | What moves | What the visitor can do | True to the product | File |
|:--|:--|:--|:--|:--|
| 1. The ledger opens | A 3D notebook flies in, opens and turns its pages, each with a day of its own; four slips become lines in it | Scroll, move the mouse | | `Opening.jsx`, `book3d.js` |
| 2. Six hours | People jump into the meeting, the sum counts up | Change the number of people | Length × attendees | `Tablet.jsx` |
| 3. You decide | A meeting asks for its project and flies there | Press "Accept" | Attribution queue, same word on the button | `Tablet.jsx` |
| 4. Hired | A form is filled in; the candidate moves from New to Hired | Press any step | Forms and the five steps of `src/app/hiring.js` | `Tablet.jsx` |
| 5. Made personal | One letter becomes three, each gets its name and a stamp and flies as a paper plane into the LedgerAI logo | Type a name | `{{name}}` fields, planned emails | `Letters.jsx` |
| 6. The hourglass | 60 grains, one for each hour of a budget, fall and pile up; a bell rings at 80% | Add meetings, start a new month (the glass turns over) | The warning at 80% of a monthly budget (`server/utils/budgetAlerts.js`) | `Hourglass.jsx`, `sand.js` |
| 7. Private | A message is locked, sealed, opened by us and opened by the recruiter | Write a message, press any step | The same code that locks real applications (`src/utils/portalCrypto.js`) | `Sealed.jsx` |

## Every screen size

The space on the screen decides, not the kind of device. Turning a phone or tablet gives the other layout at once, and `keepPlace.js` keeps the visitor at the same part of the page.

| Space | Tablet | Examples (visible area) |
|:--|:--|:--|
| Wide and high: from 1000 × 600, on its side | On its side with two parts, title above | Computer, 1180 × 746 tablet on its side |
| Upright, from 540 high | **One part as large as the screen allows; the next one slides in** | 390 × 700 phone, 820 × 1100 tablet |
| On its side, but narrower than 1000 or lower than 600 | One part, title beside it | 844 × 340 phone on its side, 717 × 660 folding phone |
| Anything smaller | The scenes follow each other without sliding | A phone with its keyboard open |

- Everything on the tablet is measured in the size of its letters (`--e`). The space decides how large that is, so it looks the same on 320 pixels and on 2560.
- With one part at a time each half has to make sense alone. The people and the slider therefore have their sum on the same screen, and the form and the hiring steps play one after the other.
- `e2e/landing.spec.js` opens every part on 18 sizes and checks that nothing is cut off, hidden, too small or wider than the screen.

Names and numbers are examples, and the page says so.

## How it is built

- **three.js draws only the first scene.** Its 133 KB are fetched after the words are on the screen. Everything else is HTML and CSS with 3D transforms, so the text stays sharp, selectable and readable for screen readers.
- **No picture or model of the book is downloaded.** The browser calculates the bent pages and draws what is written on them, with the colours of `src/styles/tokens.css`.
- **The front page is now a file of its own** (`src/landing/front.js`). Other pages no longer load it: the code every page needs went from 129 to 125 KB.
- **The sand is real physics**: 60 round grains that push each other (`sand.js`). The computer stops calculating when they lie still.
- **One button stopped everything that moves by itself** ([W3C, pause, stop, hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)). The owner had it removed in [phase 16](./phase-16.md#nothing-can-be-skipped-or-paused).
- **Less motion**, chosen on the device or in LedgerAI: every scene is finished and still, and three.js is not loaded. A picture shows the notebook. The same picture appears where 3D does not work.
- Everybody's GitHub picture is kept in `public/landing/people`, so visitors do not have to ask GitHub for it.

## Done when

- [x] No picture of the app on the page
- [x] Every scene shows something LedgerAI really does
- [x] The headline can be read within 2.5 s on a slow phone (`e2e/speed.spec.js`)
- [ ] Scrolling is smooth on a real phone (only a person with a phone can judge this)
- [x] Works with the keyboard, with less motion and without 3D (`e2e/landing.spec.js`)
- [x] Colours only from `src/styles/tokens.css`, unchanged
- [x] Fits upright and on its side, from a small phone to a large monitor (`e2e/landing.spec.js`)
- [ ] Everybody has agreed to be on the page, with this role

---
[Back to the plan index](../README.md)

## The opening logo is back (26 December 2026)

Phase 12 removed the animation in which the letters of the logo come together. The owner missed it: it is the work of Prakash, who designs the brand and the motion. It plays again, with these differences:

| | Before phase 12 | Now |
|:--|:--|:--|
| When | every visit and every reload | once per visit (browser tab) |
| How long | 4.9 seconds, up to 8 | 3.2 seconds. The logo is complete after 2; only the still end is shorter |
| Download | 653 KB | 92 KB (`logo.mp4`), or 121 KB where a browser cannot play that |
| The page behind it | came afterwards | loads meanwhile |

- **Where:** [`src/landing/intro.js`](../../../src/landing/intro.js). The build writes it into `index.html` in front of the page, outside React, so it does not wait for the app. The development server does not show it.
- **Closing it:** Skip, a click anywhere, or any key. Since [phase 16](./phase-16.md#nothing-can-be-skipped-or-paused) it always plays to its end.
- **Not shown** with less motion, with data saving, to somebody who is signed in, and at any address but `/`. If the video has not begun after 1.5 seconds, the page appears without it.
- **The videos** in `public/landing/intro/` were made with ffmpeg from `starting-transparent.webm` in the history (before commit `039831a`), on today's cream `#F3ECDE`. The drawing is unchanged.
- Its test found an older mistake: leaving the front page while the notebook was still loading could crash its drawing. Fixed in `Opening.jsx` and `Tablet.jsx` (then `Notebook.jsx`).

## Five changes the owner asked for (26 December 2026)

Everything else on the page stayed as it was.

| Wish | What was done | File |
|:--|:--|:--|
| Every page of the opening book showed the same day | 15 pages, one for each working day from 27 November to 17 December, each with its own lines. The total is added up from those lines, so it is always right. A phone shows the last five, because its book turns two leaves | `book3d.js` |
| The second book should be a tablet, not a book | A tablet with a black case and a menu (Meetings, Projects, Hiring). It stands up as you reach it, stays, and its screens slide past inside it. A fingertip replaces the mouse arrow. The words, the slider and the buttons are the same | `Tablet.jsx` (was `Notebook.jsx`) |
| "One message, made personal" was slow, and the planes flew to nowhere | One round takes 9 seconds instead of 9.8 **with** a new ending: the planes follow curved paths into the logo, which takes in each one. "Sent, and kept in one place." The waits before folding and flying are shorter, and the costly blur under the planes is gone | `Letters.jsx` |
| The headline should be a design | Three lines, from the left over the middle to the right. In each one something orange sinks into something black | `LandingPage.jsx` |
| The corners of the hourglass were cut off while it turned, and it should never be in front of the text | It is drawn on a larger square, stands behind the words, and steps back while it turns so that it does not reach them | `Hourglass.jsx` |

**The logo and not a globe:** a globe says "internet". The logo says where the emails are kept, which is what the scene is about.

**The three fonts of the headline** are [Anton](https://fonts.google.com/specimen/Anton), [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif) Italic and [Caveat](https://fonts.google.com/specimen/Caveat) Bold, all under the SIL Open Font License. Outfit is the fourth. The files in `src/assets/headline` hold only the letters of the headline: 12 KB together, inside the stylesheet, so the headline never jumps from one font to another. **Whoever changes the headline has to make them again**, with `pyftsubset` from [fonttools](https://fonttools.readthedocs.io/en/latest/subset/) and `--text="…"`.

The tests found an older mistake on the way: in a busy browser the opening could run backwards for a moment and push the headline down. Fixed in `Opening.jsx`.
