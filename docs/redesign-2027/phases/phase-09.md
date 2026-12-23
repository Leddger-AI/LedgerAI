# Phase 9: Insights and knowledge base

**Goal:** Answers with their sources.

**Status:** not started

## Research behind it

- [Notion](https://www.notion.com): Ask first, sources beside the answer.
- [Stripe](https://stripe.com): Charts share one restrained palette.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Recruiting analysis](../screenshots/analysis.webp) `/dashboard/analysis` | Empty stages take most of the chart | Funnel with conversion between stages |
| [Template analytics](../screenshots/template-analytics.webp) `/dashboard/template-analytics` | Blue palette used on no other page; four button styles in one row | Shared charts and one toolbar |
| [Reports](../screenshots/reports.webp) `/dashboard/reports` | Chart colours do not match other pages | Printable report with a written summary |
| [Export](../screenshots/export.webp) `/dashboard/export` | History lasts only for the session | Same page, shared parts |
| [Knowledge base](../screenshots/knowledge-base.webp) `/dashboard/knowledge-base` | Says "vector registry" but there are no vectors; asks for Slack IDs; titled "Phase 1 Ingestion Engine" | Ask first, sources beside the answer, simple upload |

## Work

- [ ] One chart style for all pages: same colours, a text summary and a data table
- [ ] Recruiting: funnel with conversion between stages
- [ ] Reports: a printable page with a short written summary calculated from the data
- [ ] Export: keep a history
- [ ] Knowledge base: question box first, answer with quoted sources, simple upload; hide Slack IDs under "Advanced"

## Done when

- [ ] Every chart can be read without colour
- [ ] Every answer shows its source, or says that none was found

## Tests

- Totals compared between Reports, Export and Home
- Accessibility test
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Answers depend on a Gemini key. Without one, the page must say it is showing matching passages.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
