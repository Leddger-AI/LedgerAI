# Phase 3: App frame and navigation

**Goal:** Find anything in two clicks, or by typing.

**Status:** finished on 23 December 2026; live since the same day ([pull request 82](https://github.com/Leddger-AI/LedgerAI/pull/82))

## Research behind it

- [Linear redesign, part 2](https://linear.app/now/how-we-redesigned-the-linear-ui): They redesigned the sidebar and header first because they frame every page.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): The sidebar should recede once you have arrived.

## Work

- [x] Replace the icon rail plus second menu in `src/App.jsx` with one labelled sidebar
- [x] Group by job: Today, Time, Hiring, Forms, Email, Insights, Settings
- [x] Phone: four labelled tabs and "More"
- [x] Search box (Ctrl or Cmd + K) for pages, projects, candidates and forms
- [x] Skeletons instead of the full-screen illustration while a page loads
- [x] Split the 1,320-line `src/App.jsx` into session, data and frame files
- [x] Keep every existing address working

## Done when

- [x] All 37 dashboard addresses still open
- [x] Each page has exactly one `h1`
- [x] Nothing shifts when a page finishes loading

## Tests

- Existing test of every page
- New: open a page from search using only the keyboard
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Highest-risk phase for hidden breakage. Do the file split without visual changes, as its own commit.

## Results

Checked on 23 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| `src/App.jsx` | 1,329 lines | 95 lines; the rest is in `src/app/` |
| `src/App.css` | 1,254 lines | 344 lines; the styles nothing used are gone |
| Dashboard pages with exactly one `h1` | 2 of 37 | 37 of 37 |
| Backend tests | 387 pass | 387 pass |
| Browser tests | 82 pass | 87 pass |

Screenshots: [Projects before and after](../screenshots/phase-03-before-after.webp), [search and phone](../screenshots/phase-03-search-phone.webp).

**The split** is its own commit. 123 of 131 screenshots were the same before and after it. The other eight differed only in clock times and in animations caught at another moment.

| File in `src/app/` | What it holds |
|:--|:--|
| `pageList.js` | Every page: address, name, group and search words |
| `useSession.js` | Who is signed in, signing in and out |
| `useLedgerData.js`, `summary.js` | Meetings, alerts and the totals made from them |
| `Frame.jsx`, `Sidebar.jsx`, `PhoneMenu.jsx`, `SearchDialog.jsx` | The menu, the tabs and search |
| `DashboardPage.jsx` | Which component each page shows |

**Changed on 26 December:** the owner wanted the two menus back, without the folding groups and the search box in the menu. See [menus and texture](../08-menus-and-texture.md).

**Menu.** Seven groups; one is open at a time. All addresses are unchanged. Some pages have clearer names, the same in the menu and as the page title: Command Center is "Time overview", Meet is "Interviews", Template Analytics is "Form analytics", and Schedule is "Scheduled emails". The old names still work in search.

**Phone.** Below 1024 px: a top bar with alerts and search, the tabs Today, Time, Hiring and Email, and "More" for Forms, Insights and Settings.

**Search.** Ctrl or Cmd + K, or the search button. A project opens on its card, a candidate opens in Sourcing, and a form opens in Preview Studio. If one list cannot be read, search says which one.

**Loading.** The menu is there at once and stays. Only the page part shows grey lines, below its real title. Pages that need meetings wait for them instead of showing zeros. The animation file and its library are removed.

**Bugs found and fixed on the way**

- When the server failed, pages showed zeros as if there were no meetings. Now they say that the meetings could not be loaded, with "Try again".
- An answer that arrived after signing out could have put one person's meetings on screen for the next person. Late answers are now dropped.
- A person without a photo had their name sent to another website (dicebear.com) to draw their initials in the menu. The initials are now drawn in the page.
- Calendar, Sourcing, Profile and Integrations moved while loading.

**How "nothing shifts" is tested.** Every page is opened with slow answers. The title must stay in one place on every frame, and the browser's own layout-shift score must be under 0.005. An 80 px jump, added on purpose, makes the test fail. Today and the four form builders are not part of the title check, because they get a new design in phases 4 and 7. The spreadsheet in Roster Studio is not counted, because another project makes it.

**Left open, on purpose**

- Only the frame and the page titles are new. What is on each page changes in phases 4 to 10.
- The setup was checked with an automated accessibility test and by keyboard, not yet by a person using a screen reader or on a real phone.
- Signing in with a real Google account was not tried here. That code was rearranged, so try it once after the merge.


---
[Back to the plan index](../README.md)
