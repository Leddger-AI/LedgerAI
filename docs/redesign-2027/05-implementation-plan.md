# 05. Implementation plan

Fifteen phases, 0 to 14. Each is its own pull request, can go live on its own, and leaves the site working.

| Phase | Name | Pages | Needs | Size |
|--:|:--|--:|:--|:--|
| [0](./phases/phase-00.md) | Truth and urgent fixes | 1 | - | Small |
| [1](./phases/phase-01.md) | Design tokens and fonts | all | 0 | Small |
| [2](./phases/phase-02.md) | Shared building blocks | all | 1 | Medium |
| [3](./phases/phase-03.md) | App frame and navigation | all | 2 | Large |
| [4](./phases/phase-04.md) | Home and Command Center | 2 | 3 | Medium |
| [5](./phases/phase-05.md) | Time pages | 5 | 3 | Large |
| [6](./phases/phase-06.md) | Projects, team, sourcing and interviews | 4 | 3 | Large |
| [7](./phases/phase-07.md) | Forms | 8 | 3 | Large |
| [8](./phases/phase-08.md) | Email and files | 7 | 3 | Large |
| [9](./phases/phase-09.md) | Insights and knowledge base | 5 | 3 | Medium |
| [10](./phases/phase-10.md) | Settings, sign-in and legal pages | 10 | 2 | Medium |
| [11](./phases/phase-11.md) | Recruiter and candidate flow | 3 | 2, 7 | Medium |
| [12](./phases/phase-12.md) | Landing page | 2 | 0, 1, 2 | Medium |
| [13](./phases/phase-13.md) | Motion, speed and accessibility | all | 4 to 12 | Medium |
| [14](./phases/phase-14.md) | Real accounts and launch | all | 13 | Small |

## Order

1. **Phase 0 first.** It removes untrue claims and stops lost work. The site can be shown to an employer after it.
2. **Phases 1 to 3** are the base for everything else.
3. **Phase 12 (landing) can move up** to directly after phase 2, because it is the page employers see first.
4. Phases 4 to 11 can be done in any order. Suggested: 4, 6, 5, 7, 8, 9, 11, 10.
5. Phases 13 and 14 come last.

## How each phase runs

1. Take "before" screenshots and measurements.
2. Build with shared parts; keep addresses and stored data compatible.
3. Test (see [06](./06-testing-and-verification.md)).
4. Take "after" screenshots; fill in "Results" in the phase file.
5. Open a pull request. The owner reviews the look before it is merged.
6. Check the live site after release.

If something goes wrong, revert that phase's pull request. No phase deletes stored data.

## Decisions the owner needs to make

| Decision | Proposal | Needed before |
|:--|:--|:--|
| Product name | LedgerAI everywhere | Phase 0 |
| Delete the live test entry `octocat` | Yes | Phase 0 |
| What the product is, in one line. The landing page says "secure recruitment"; the app is mostly meeting time and hiring | "See where your team's meeting time goes, and hire without the busywork" | Phase 12 |
| Keep, close or merge PRs #62 and #63 | Reuse the ideas, then close | Phase 6 |
| Merge overlapping pages (Drafts, Active, Scheduled; Email, Bulk campaign; both analytics pages) | Yes, old addresses keep working | Phase 7 |

## Not included

3D scenes, video backgrounds, new paid services, billing, and new AI features. Each can be planned later.


---
[Back to the plan index](./README.md)
