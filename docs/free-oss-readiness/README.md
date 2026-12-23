# Free & Open-Source Readiness — Research, Plan, Analysis and Implementation

**Period:** 11–12 December 2026
**Branch:** `feat/free-oss-readiness` (stacked on `feat/oss-integrations-and-feature-docs`, PR #71)
**Scope:** Whole application — backend API, React dashboard, public forms, tooling.

LedgerAI is a **free, open-source** project that anyone can use and contribute to.
This work brought the codebase in line with that: no money anywhere, only the user's
own data on screen, a layout that works on phones, tablets and laptops, a much faster
first load, and the tooling (CI, lint, tests, keep-alive) needed to run it in production.

## Documents

| # | Document | What it covers |
|:-:|:--|:--|
| 01 | [Research & audit](./01-research-and-audit.md) | How the app was analysed, the starting state (tests, lint, build, services), every problem found, with evidence |
| 02 | [Plan & decisions](./02-plan-and-decisions.md) | Problem statement, product decisions (time instead of money, Drive later), priorities, success criteria |
| 03 | [Implementation](./03-implementation.md) | Every change by area: data model, API, UI shell, pages, AI, Knowledge Base, security, performance, tooling |
| 04 | [Testing & verification](./04-testing-and-verification.md) | Automated tests, API walkthroughs, click-through tests, the layout-sweep method, and the bugs testing caught |
| 05 | [Readiness scorecard & roadmap](./05-readiness-scorecard-and-roadmap.md) | Star rating per feature (before → after), what still needs an owner action, and the next features |
| 06 | [Operations runbook](./06-operations-runbook.md) | Environment variables, database migrations, the legacy-budget script, CI and keep-alive setup, release checklist |

## Results at a glance

| Measure | Before | After |
|:--|:--|:--|
| Money in the UI/API (`$`, rates, costs) | Throughout Home, Projects, Teams, Reports, Calendar, landing page | **None** — meeting time in person-hours |
| Hardcoded sample/fake data | Projects, people, interviews, alerts, KB docs, charts, GitHub "analysis" | **None** — empty states instead |
| Pages usable at 375 px (phone) | 0 of 37 (sidebars covered the screen) | **37 of 37** |
| First-load JavaScript (gzipped) | ~1.45 MB | **~191 KB** |
| Backend tests | 289 passing | **319 passing** (also run without a local `.env`) |
| ESLint | 2,030 problems | **0 errors**, 35 advisory warnings |
| CI / keep-alive | None | GitHub Actions for both |
| Features rated ★★★★ or better | 11 of 22 | **18 of 22** (the other 4 need an owner action — see doc 05) |

## How to read this

Start with **05** for the current state, **06** before deploying, and **01–04** for the
reasoning and evidence behind each change. Older per-feature docs in
[`docs/features/`](../features/) still describe dollar costs and hourly rates; where they
disagree with this folder, this folder is current.
