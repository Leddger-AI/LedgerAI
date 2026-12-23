# Phase 0: Truth and urgent fixes

**Goal:** Everything the site says is true, and no work is lost.

**Status:** built and tested on 23 December 2026; live since the same day ([pull request 79](https://github.com/Leddger-AI/LedgerAI/pull/79))

## Research behind it

- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): A misleading status damages trust, so remove it instead of decorating it.
- [Oura](https://ouraring.com): Claims carry a footnote; ours must be provable.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Email preferences](../screenshots/unsubscribe.webp) `/unsubscribe` | Top links run together as plain blue text because the page never loads their stylesheet | Small branded page with one clear button; no marketing menu |

## Work

- [x] Set `lastSignedInUidRef` when a saved session is restored in `src/App.jsx`, and never replace an open page with the full-screen loader
- [x] Remove or correct all 11 "Must fix" items in [02](../02-real-data-audit.md). Item 10 (`octocat`) only after the owner approves
- [x] Remove the two "coming soon" items and reword the knowledge base page
- [x] Refresh alerts when the server returns an empty list; correct the two "mock data" log messages
- [x] Fix `A1:NaN`, the unsubscribe page menu and the public form submit button
- [x] Correct the privacy policy date

## Done when

- [x] Text typed in one tab survives opening a second tab
- [x] No page contains a claim without a feature behind it
- [x] The word check passes

## Tests

- New browser test: type, open a second tab, text is still there
- New browser test: landing page does not contain "Match", "Plagiarism", "Commit Pulse"
- New backend-free check that fails on `mock calculation` or `MOCK-CODE` in `src/`
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

The sign-in listener is sensitive. Test email login, page reload, second tab, sign-out and switching accounts.

## Results

**Changed as planned**

- A second tab no longer interrupts the first. The new browser test fails on the old code and passes on the new.
- All 11 "Must fix" items are done. Resume upload itself is still phase 11; until then the switch is gone.
- `octocat` is removed by the server the first time it starts with this version, and can no longer be added (`server/utils/testContributor.js`). The live record is gone: checked after the merge.
- Alerts clear when the server has none. This test also fails on the old code.
- `npm run lint` now also runs `scripts/check-real-content.mjs`, which stops removed claims from coming back.
- The product is called LedgerAI everywhere people can read it. The web address keeps its spelling, because changing it would break links and sign-in.

**Found while doing it, and fixed too**

- The email checker always showed 0 links, 0 questions and 0 spam words. It now counts them.
- Two landing illustrations had claims drawn into the picture: "Zero Trust Policy", "Secure Audit Trail", "Secure access without VPN". Both are removed, which also saves about 860 KB.
- The landing page said the access code creates the encryption key. It does not: a separate key pair does.
- The landing page offered "Share recruiter access" across teams. Accounts cannot be shared. The text now describes meeting time.
- The GitHub sign-in page always said "Your account is already connected" and that it would "sync your repositories and developer metrics". Neither was true.
- The Command Center panel showed invented "healthy" results to people who were not signed in.
- The privacy policy said "military-grade" encryption. It now says what is encrypted.

**Checked and kept:** the three faces on the contributor wall are the repository's real contributors.

**Left open**

- The privacy policy does not say that meeting titles can be sent to Google Gemini when AI suggestions are used. The owner should approve the wording (phase 10).
- The landing page keeps its headline and opening animation until phase 12.

Screenshots: [landing page after phase 0](../screenshots/phase-00-landing.webp), [on a phone](../screenshots/phase-00-landing-phone.webp).

---
[Back to the plan index](../README.md)
