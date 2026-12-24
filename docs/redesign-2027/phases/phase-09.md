# Phase 9: Insights and knowledge base

**Goal:** Answers with their sources.

**Status:** live since 24 December 2026, pull request [88](https://github.com/Leddger-AI/LedgerAI/pull/88)

## Research behind it

- [Notion](https://www.notion.com): Ask first, sources beside the answer.
- [Stripe](https://stripe.com): Charts share one restrained palette.

**Charts without colour**

- [Government Digital Service, text descriptions for charts](https://accessibility.blog.gov.uk/2023/04/13/text-descriptions-for-data-visualisations/): Say in words what the chart shows, and give the numbers as a table.
- [UK Government Analysis Function, data visualisation: charts](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts) and its [checklist](https://analysisfunction.civilservice.gov.uk/policy-store/charts-a-checklist): Direct labels instead of a legend, bars that start at zero, and no meaning by colour alone.

**Funnel**

- [Ashby, understanding funnel metrics](https://docs.ashbyhq.com/understanding-funnel-metrics), [passthrough report](https://docs.ashbyhq.com/passthrough-report-features-and-faq) and [pipeline history](https://docs.ashbyhq.com/pipeline-history): Count how many ever reached a step, not only who stands there now.
- [Greenhouse, pipeline history and pass-through rates](https://support.greenhouse.io/hc/en-us/articles/204636795-Pipeline-History-and-Pass-through-Rates), [Personio, passthrough rates](https://support.personio.de/hc/en-us/articles/27178747544861-Summary-of-passthrough-rate-calculations) and [Gem, metric definitions](https://help.gem.com/external/dashboard-metric-and-widget-definitions): The rate is those who went on, divided by those who reached the step.

**Answers with sources**

- [NotebookLM, citations](https://support.google.com/notebooklm/answer/16179559?hl=en) and [sources](https://support.google.com/notebooklm/answer/14276569?hl=en): Numbered citations that open the quoted place in the document.
- [Elastic, what is BM25](https://www.elastic.co/what-is/bm25) and [its variables](https://www.elastic.co/blog/practical-bm25-part-2-the-bm25-algorithm-and-its-variables): The formula that ranks the passages, so finding them needs no AI service.

**Files and paper**

- [OWASP, CSV injection](https://owasp.org/www-community/attacks/CSV_Injection) and [CWE-1236](https://cwe.mitre.org/data/definitions/1236): Text that starts with `=`, `+`, `-` or `@` can run as a formula in a spreadsheet.
- [MDN, printing](https://developer.mozilla.org/docs/Web/CSS/Guides/Media_queries/Printing), [Piccalilli, printing the web](https://piccalil.li/blog/printing-the-web-making-webpages-look-good-on-paper/) and [Flavio Copes, print CSS](https://flaviocopes.com/css-printing/): No controls on paper, and rows that are not cut in two.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Recruiting analysis](../screenshots/analysis.webp) `/dashboard/analysis` | Empty stages take most of the chart | Funnel with conversion between stages |
| [Template analytics](../screenshots/template-analytics.webp) `/dashboard/template-analytics` | Blue palette used on no other page; four button styles in one row | Shared charts and one toolbar |
| [Reports](../screenshots/reports.webp) `/dashboard/reports` | Chart colours do not match other pages | Printable report with a written summary |
| [Export](../screenshots/export.webp) `/dashboard/export` | History lasts only for the session | Same page, shared parts |
| [Knowledge base](../screenshots/knowledge-base.webp) `/dashboard/knowledge-base` | Says "vector registry" but there are no vectors; asks for Slack IDs; titled "Phase 1 Ingestion Engine" | Ask first, sources beside the answer, simple upload |

## Work

- [x] One chart style for all pages: same colours, a text summary and a data table
- [x] Recruiting: funnel with conversion between stages
- [x] Reports: a printable page with a short written summary calculated from the data
- [x] Export: keep a history
- [x] Knowledge base: question box first, answer with quoted sources, simple upload; hide Slack IDs under "Advanced"

## Done when

- [x] Every chart can be read without colour
- [x] Every answer shows its source, or says that none was found

## Tests

- Totals compared between Reports, Export and Home
- Accessibility test
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Answers depend on a Gemini key. Without one, the page must say it is showing matching passages.

## Results

Checked on 24 December 2026 on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 426 pass | 443 pass |
| Browser tests | 120 pass | 131 pass |
| Lint | 0 errors, 16 warnings | 0 errors, 12 warnings |

Screenshots: [before and after](../screenshots/phase-09-before-after.webp), [details](../screenshots/phase-09-details.webp), [phone](../screenshots/phase-09-phone.webp). "Before" and "after" use different test accounts, so their data differs. In the screenshots a stand-in writes the answer of the knowledge base, not Google Gemini.

**Charts** (`src/ui/Chart.jsx`): columns and bars in one colour for all pages of the dashboard. Each value stands in words next to its bar or appears when the pointer is on it, and "Show as table" gives the same numbers as a table. Pie charts are gone, because they need colours to tell their parts apart. The older page `/analytics`, which needs a sign-in but is outside the dashboard, keeps its old charts until its own phase.

**Recruiting analysis** (`src/pages/AnalysisPage.jsx`, `server/utils/recruitingFunnel.js`): how many reached each step, how many went on, are there now or left there. The steps come from the history of each candidate, so somebody rejected after an interview still counts for the interview. The page says when a candidate has no such history.

**Reports** (`src/pages/ReportsPage.jsx`, `src/insights/report.js`): a period and a project, kept in the address of the page. The summary is calculated from the meetings, not written by AI. A period that is still running is compared with the same point of the period before. On paper the menu and buttons disappear and every meeting is listed.

**Export** (`src/pages/ExportPage.jsx`, `server/utils/exportData.js`): the last 20 downloads are remembered in the account, each with a button to download it again. The files themselves are not kept.

**Form analytics** (`src/pages/FormAnalyticsPage.jsx`, `src/insights/`): the number of answers over time, one page per form with ratings and choices counted, each answer in full, and reports by email. New answers are fetched when the page opens, so the "Sync" button is gone.

**Knowledge base** (`src/pages/KnowledgePage.jsx`, `src/knowledge/`, `server/utils/kbAsk.js`): the question comes first. Without a Gemini key the page shows the matching passages and says so. With a key, Gemini writes the answer from these passages. An answer is only shown when it names a passage, and every quote is checked against the document. "Show in the document" opens the document at the quote. If nothing fits, the page says that no answer was found. The Slack import is under "Advanced" and asks for no IDs.

**How it is tested** (`e2e/insights.spec.js`, `server/tests/insights.test.js`, `server/tests/kbAsk.test.js`): the same meetings give the same hours in Reports, Time overview, Today and the export. The browser tests also check contrast, printing and a 360 px wide phone. Five parts of the code were broken on purpose, and tests failed for each.

**Bugs found and fixed on the way**

- Of several scheduled reports, only the last one set up was ever sent, and it was sent at once. Each report now has its own schedule, and reports that already exist are repaired when the server starts.
- Any number in a form was counted as a rating, also a phone number or a year.
- Exports stopped at 1,000 records. The PDF export stopped after 100.
- A meeting title that starts with `=` could run as a formula in a spreadsheet.
- Days were counted in the time zone of the server, not of the person.

**Left out on purpose:** the "minimum AI confidence" slider in Reports (the value is in the CSV file), and the team, owner and scope IDs in the knowledge base, which changed nothing.

**Still open**

- An answer by the real Google Gemini was not tried. The tests use a stand-in, because no key is available here.
- No report by email was sent for real. That needs a connected sender on the live site.
- The privacy policy does not say yet that a question and its matching passages go to Google Gemini when a key is set (phase 10).


---
[Back to the plan index](../README.md)
