# Phase 2: Shared building blocks

**Goal:** One set of parts for every page.

**Status:** built and tested on 23 December 2026; live since the same day ([pull request 81](https://github.com/Leddger-AI/LedgerAI/pull/81))

## Research behind it

- [Attio](https://attio.com): Tables and side panels carry most of the product.
- [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html): Controls at least 24 x 24 px.
- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): Empty states tell status, teach and offer a start.

## Work

- [x] Create in `src/ui/`: Button, Field, Select, Switch, Card, PageHeader (with `h1`), Stat, Table, Tabs, Badge, Dialog, SidePanel, Toast with undo, EmptyState, Skeleton
- [x] Add a development-only page `/dev/ui` that shows every part in every state
- [x] Move the Files page first, as a trial

## Done when

- [x] Each part works by keyboard and screen reader
- [x] Files uses only shared parts

## Tests

- Browser test for Dialog focus, Escape and Tab order
- Accessibility test on `/dev/ui`
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Building too much. Add a part only when two pages need it.

## Results

Checked on 23 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Files page code | 880 lines, with 534 of its own styles | no styles of its own; only parts from `src/ui/` |
| Backend tests | 386 pass | 387 pass |
| Browser tests | 75 pass | 82 pass |

Screenshots: [all parts](../screenshots/phase-02-parts.webp), [Files before (top left) and after](../screenshots/phase-02-files.webp).

**The parts** are listed in `src/ui/index.js`. To see every one in every state, run `npm run dev` and open `/dev/ui`. A normal build leaves that page out; this was checked in the built files.

- Dialog and SidePanel use the browser's own `<dialog>`. Focus stays inside, Escape closes it, and focus goes back to the button that opened it. When the action cannot be undone, the safe button is focused first.
- Messages (Toast) go away after 6 seconds, or 10 when they offer Undo. Errors stay until closed.
- Buttons are 36 px high, and 44 px on touch screens.

**Files page**

- A table replaces the cards. The file name opens the file.
- An empty account sees what the page is for and one "New file" button.
- It says how much room is left when 3 or fewer of the 20 places remain.
- If a delete fails, the dialog says so and the file stays. Before, it was a browser pop-up.

**Bugs found and fixed on the way**

- One very large spreadsheet (200,000 filled cells in the test) made the whole Files page fail with a server error. The new backend test fails on the old code.
- A blank sheet could be shown as "null rows", and sheets counted empty grid space. Only the filled part is counted now.
- The delete window had no dialog role, did not keep focus inside, and could not be closed by keyboard.

**Left open, on purpose**

- Only Files uses the parts so far. Other pages move over in phases 3 to 12. About 30 browser pop-ups (`alert` and `confirm`) go away with them.
- Undo is ready in Toast, but Files does not use it: a deleted file cannot be brought back, so it asks first. Phases 5 and 10 use Undo.
- Checked with an automated accessibility test and by keyboard, not yet by a person using a screen reader.


---
[Back to the plan index](../README.md)
