# Phase 15: A front page that shows LedgerAI at work

**Goal:** A visitor sees the main features happen, in a page that could belong to no other product.

**Status:** plan of 26 December 2026. Nothing is built; the owner decides first.

## Why the present page is not enough

The owner found it plain, without movement, and "like a copy of ZYNC", their other project. A comparison of both live pages confirms it: the same order (big headline, one line, two buttons, a picture of the app rising from below, then blocks with features). Many software pages use this order.

[Phase 12](./phase-12.md) replaced the older page, which had moving tours, with still pictures of the app. The tours showed features that did not exist, so they had to change; but taking all movement out was too much.

## What the owner asked for

- Show how the main features work, with movement
- No pictures of the app after signing in
- Unique, not like ZYNC
- The colours stay exactly as they are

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

## The idea: the ledger that writes itself

LedgerAI is named after an account book. So the page is one: a real book on the cream wall. It opens as you scroll. Meetings, applications and emails are loose slips of paper that fly in and become lines.

![Storyboard with six scenes](../screenshots/phase-15-storyboard.webp)

| Scene | What moves | What the visitor can do | True to the product |
|:--|:--|:--|:--|
| 1. The ledger opens | The book turns and opens; slips fly in | Scroll | |
| 2. Time adds itself up | People land on the line, the sum counts up | Change the number of people | Length × attendees |
| 3. Meetings find their project | A slip floats to its tab | Press "That's right" | Attribution queue |
| 4. A form becomes a colleague | Answers fold into a card that moves to Hired | Scroll | Forms and Sourcing |
| 5. One letter becomes many | Names change, a stamp sets the time, letters fly off | Type a name | Emails, planned emails |
| 6. Sealed with wax | Words turn into cipher and go into an envelope | Type a sentence | The real encryption code |
| End | The book closes, "Start with this week's meetings." | Start free | |

Names and numbers in the scenes are examples, and the page says so.

## How it is built

1. **Trial:** only scene 1, on a free preview address. The owner decides on it before anything else is made.
2. Scenes 2 and 3
3. Scenes 4 and 5
4. Scene 6, the end, the phone version
5. Tests, measurements, then one publication together with the menus and the texture (each publication costs credits)

- three.js only for the book and loaded after the headline is there; the paper slips and pages are ordinary HTML with 3D transforms, so text stays sharp and readable for screen readers.
- Phones get the same story with lighter movement.
- People who ask their device for less motion see each scene finished and still.
- Movement that starts by itself and lasts longer than five seconds can be paused ([W3C, pause, stop, hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)).

## Done when

- [ ] No picture of the app on the page
- [ ] Every scene shows something LedgerAI really does
- [ ] The headline can be read within 2.5 s on a slow phone, as now
- [ ] Scrolling stays smooth on a middle-class phone
- [ ] Works with the keyboard, with less motion, and without 3D
- [ ] Colours only from `src/styles/tokens.css`, unchanged

## Watch out for

- The size of three.js must be measured in the trial. If it is too heavy, the book is made with CSS alone; the storyboard already is.
- A real page that bends is the hardest part. The [three.js forum](https://discourse.threejs.org/t/another-page-flip-library-with-pages-that-bend-and-roll/95978) shows a working way.

---
[Back to the plan index](../README.md)
