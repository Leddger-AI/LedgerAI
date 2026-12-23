# Phase 1: Design tokens and fonts

**Goal:** One source for colour, type, spacing, corners and motion.

**Status:** built and tested on 23 December 2026; live since the same day ([pull request 80](https://github.com/Leddger-AI/LedgerAI/pull/80))

## Research behind it

- [Linear redesign, part 2](https://linear.app/now/how-we-redesigned-the-linear-ui): 98 theme variables became three inputs: base, accent, contrast.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): Move towards a warmer grey, without looking muddy.

## Work

- [x] Add `src/styles/tokens.css` with the values in [04](../04-design-direction.md); point the old variables in `src/index.css` at them
- [x] Serve Inter and Outfit from our own site; remove Poppins, Syne and Space Grotesk
- [x] Replace repeated colours in shared CSS with tokens
- [x] Add a lint rule that rejects new colours written directly in components

## Done when

- [x] Pages look nearly the same, but colours come from tokens
- [x] Only two font families load

## Tests

- Accessibility test on all dashboard pages
- Before and after screenshots of every page
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Many small visual changes at once. Keep the old variable names working until phase 13.

## Results

Checked on 23 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Font families the site loads | 5 (Inter, Outfit, Poppins, Syne, Space Grotesk) | 2 (Inter, Outfit) |
| Requests to Google's font servers | on every page | none |
| Where colours are written | 74 files | `src/styles/tokens.css`, plus 32 listed lines in 5 files |
| Text too pale to read easily, on pages filled with data | not measured on the old code | 0 (35 found partway through this phase, all fixed) |
| Backend tests | 386 pass | 386 pass |
| Browser tests | 67 pass | 75 pass |

Screenshots: [all 47 views, before and after](../screenshots/phase-01-before-after.webp), [landing page, before and after](../screenshots/phase-01-landing-before-after.webp).

**What a visitor notices**

- Greys are warmer, cards are a very light cream, and shadows are lighter.
- The wide lettering in the landing page headline ("Recruitment") is now Outfit.
- Links and small labels in green-blue are darker.

**Found and fixed on the way**

- In the form builders, switches that were on and the selected device button were invisible. They used a colour name, `--color-blue`, that was never defined.
- Buttons and fields used the browser's own font. They now use ours.
- The numbers inside the Command Center rings, the links on Projects and Team, and the hints on the recruiter page were too pale.

**How it stays that way**

- `npm run lint` runs `scripts/check-colors.mjs`, which stops new colours, font names and Google font links outside the token file. The 32 allowed lines are listed there with reasons: a grid library's settings, colour pickers for forms, Google's logo, and the Home illustration that phase 4 removes.
- `e2e/tokens.spec.js` checks the loaded fonts, the switches, and the contrast of five pages that hold real saved data. All 8 tests fail when the old behaviour is put back.
- Every browser test that watches for page problems now also fails if the page asks Google for a font.

**Left open, on purpose**

- See-through blacks and whites such as `rgba(20, 20, 20, 0.08)` are still written in place. Pages lose them as they are redesigned.
- Text sizes, spacing and corner tokens exist, but old pages do not use them yet. Phases 2 to 12 do that, page by page.
- `src/styles/tokens.css` keeps teal, blue, indigo, violet, pink and orange, because older pages still use them. Phase 13 removes what is no longer used.
- A person can still choose Roboto, Open Sans or Lato for their own form. The site has never loaded those, so they only show on devices that have them. Phase 7 decides.


---
[Back to the plan index](../README.md)
