# Phase 0: Truth and urgent fixes

**Goal:** Everything the site says is true, and no work is lost.

**Status:** not started

## Research behind it

- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): A misleading status damages trust, so remove it instead of decorating it.
- [Oura](https://ouraring.com): Claims carry a footnote; ours must be provable.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Email preferences](../screenshots/unsubscribe.webp) `/unsubscribe` | Top links run together as plain blue text because the page never loads their stylesheet | Small branded page with one clear button; no marketing menu |

## Work

- [ ] Set `lastSignedInUidRef` when a saved session is restored in `src/App.jsx`, and never replace an open page with the full-screen loader
- [ ] Remove or correct all 11 "Must fix" items in [02](../02-real-data-audit.md). Item 10 (`octocat`) only after the owner approves
- [ ] Remove the two "coming soon" items and reword the knowledge base page
- [ ] Refresh alerts when the server returns an empty list; correct the two "mock data" log messages
- [ ] Fix `A1:NaN`, the unsubscribe page menu and the public form submit button
- [ ] Correct the privacy policy date

## Done when

- [ ] Text typed in one tab survives opening a second tab
- [ ] No page contains a claim without a feature behind it
- [ ] The word check passes

## Tests

- New browser test: type, open a second tab, text is still there
- New browser test: landing page does not contain "Match", "Plagiarism", "Commit Pulse"
- New backend-free check that fails on `mock calculation` or `MOCK-CODE` in `src/`
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

The sign-in listener is sensitive. Test email login, page reload, second tab, sign-out and switching accounts.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
