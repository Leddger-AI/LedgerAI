# Phase 3: App frame and navigation

**Goal:** Find anything in two clicks, or by typing.

**Status:** not started

## Research behind it

- [Linear redesign, part 2](https://linear.app/now/how-we-redesigned-the-linear-ui): They redesigned the sidebar and header first because they frame every page.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): The sidebar should recede once you have arrived.

## Work

- [ ] Replace the icon rail plus second menu in `src/App.jsx` with one labelled sidebar
- [ ] Group by job: Today, Time, Hiring, Forms, Email, Insights, Settings
- [ ] Phone: four labelled tabs and "More"
- [ ] Search box (Ctrl or Cmd + K) for pages, projects, candidates and forms
- [ ] Skeletons instead of the full-screen illustration while a page loads
- [ ] Split the 1,320-line `src/App.jsx` into session, data and frame files
- [ ] Keep every existing address working

## Done when

- [ ] All 37 dashboard addresses still open
- [ ] Each page has exactly one `h1`
- [ ] Nothing shifts when a page finishes loading

## Tests

- Existing test of every page
- New: open a page from search using only the keyboard
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Highest-risk phase for hidden breakage. Do the file split without visual changes, as its own commit.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
