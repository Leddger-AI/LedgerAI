# Phase 2: Shared building blocks

**Goal:** One set of parts for every page.

**Status:** not started

## Research behind it

- [Attio](https://attio.com): Tables and side panels carry most of the product.
- [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html): Controls at least 24 x 24 px.
- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): Empty states tell status, teach and offer a start.

## Work

- [ ] Create in `src/ui/`: Button, Field, Select, Switch, Card, PageHeader (with `h1`), Stat, Table, Tabs, Badge, Dialog, SidePanel, Toast with undo, EmptyState, Skeleton
- [ ] Add a development-only page `/dev/ui` that shows every part in every state
- [ ] Move the Files page first, as a trial

## Done when

- [ ] Each part works by keyboard and screen reader
- [ ] Files uses only shared parts

## Tests

- Browser test for Dialog focus, Escape and Tab order
- Accessibility test on `/dev/ui`
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Building too much. Add a part only when two pages need it.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
