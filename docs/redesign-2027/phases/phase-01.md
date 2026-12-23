# Phase 1: Design tokens and fonts

**Goal:** One source for colour, type, spacing, corners and motion.

**Status:** not started

## Research behind it

- [Linear redesign, part 2](https://linear.app/now/how-we-redesigned-the-linear-ui): 98 theme variables became three inputs: base, accent, contrast.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): Move towards a warmer grey, without looking muddy.

## Work

- [ ] Add `src/styles/tokens.css` with the values in [04](../04-design-direction.md); point the old variables in `src/index.css` at them
- [ ] Serve Inter and Outfit from our own site; remove Poppins, Syne and Space Grotesk
- [ ] Replace repeated colours in shared CSS with tokens
- [ ] Add a lint rule that rejects new colours written directly in components

## Done when

- [ ] Pages look nearly the same, but colours come from tokens
- [ ] Only two font families load

## Tests

- Accessibility test on all dashboard pages
- Before and after screenshots of every page
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Many small visual changes at once. Keep the old variable names working until phase 13.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
