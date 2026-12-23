# Phase 12: Landing page

**Goal:** A visitor understands the product in five seconds and sees the real thing.

**Status:** not started

## Research behind it

- [Dropbox Brand (CSSDA Website of the Year 2025)](https://brand.dropbox.com): A grid of solid tiles, one idea each.
- [Scout Motors (Awwwards E-commerce of the Year 2025)](https://www.scoutmotors.com): One headline and one action per screen.
- [Lando Norris (Awwwards Site of the Year 2025)](https://landonorris.com): One accent colour, single emphasised words.
- [Cal.com](https://cal.com): Real interface pieces inside the headline.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Landing](../screenshots/landing.webp) `/` | Tours advertise features that do not exist (see 02-real-data-audit). 7 font families, 25 text colours, 18 text sizes. 1.7 MB of images. An intro of about 6-7 s plays first. | One honest story: what it does, real product screens, one call to action |
| [Welcome](../screenshots/welcome.webp) `/welcome` | Dark theme that matches nothing else; calls the product "Ledger AI" | Folded into landing, or restyled in the shared theme |

## Work

- [ ] Remove the opening animation; the headline is there at once
- [ ] New order: promise, real product view, three jobs (time, hiring, email), how encryption works, open source, start
- [ ] Product views are the real components with clearly labelled example data, or real screenshots
- [ ] Remove the four tours, the unused images and the scroll effects that hide text
- [ ] Fold Welcome into this page
- [ ] Add a page description and a share image

## Done when

- [ ] Main content visible within 2.5 s on a mid-range phone
- [ ] Under 300 KB of images
- [ ] Each claim links to a working feature

## Tests

- Speed measured before and after, three runs each
- All text is present with animations off
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

This is the page employers see first. The owner approves the text and layout before it is built.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
