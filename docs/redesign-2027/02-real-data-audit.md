# 02. Real data audit

> **Update, 23 December 2026:** everything on this page is fixed in [phase 0](./phases/phase-00.md). Resume upload came back, working, in [phase 11](./phases/phase-11.md). The list below describes the site before that.

Question asked: *does every page show real data, with no demo data, replacements or placeholders?*

**Answer: the numbers in the dashboard come from the account's own records, with the exceptions below.** The landing page is where most of the untrue content is.

Method: a search of `src/` and `server/` for demo, mock, sample, fake, dummy, placeholder, hardcoded and "coming soon", then reading each hit, then comparing with the running pages.

## Must fix (phase 0)

| # | Where | What is shown | Why it is not real | Fix |
|--:|:--|:--|:--|:--|
| 1 | `src/InteractiveTour.jsx` | "AI Match Score", "Commit Pulse Graph (90 Days)", "AI Strengths Analysis" for `torvalds` | No scoring, commit graph or AI strengths feature exists. It also presents a real person as an assessed candidate | Remove. Show the real GitHub panel (languages and recent repositories) |
| 2 | `src/InteractiveTour.jsx` | "GitHub App Authorization", private repository access | Candidates cannot connect GitHub. `StudentPortal.jsx` says nothing is shared | Remove |
| 3 | `src/LiveProductTour.jsx` | "94% Match", "Original Architecture", "0% Plagiarism Detected", "AI Screening Widget", "Git-Analytics & Commit Pulse" | None of these exist | Remove |
| 4 | `src/pages/RecruiterDashboard.jsx` | "Request Resume" switch, and a resume box in the preview | `StudentPortal.jsx` reads the setting but never shows an upload field | Hide the switch now; build the upload in phase 11 |
| 5 | `src/pages/RecruiterDashboard.jsx` | `https://ledgerai.co/apply/REC-MOCK-CODE` | Invented address | Use the real site address and a real code, or no address |
| 6 | `src/pages/OverviewDashboard.jsx` | "Data lock: RLS ON" | Fixed text. It would say ON even if protection were off | Remove |
| 7 | `src/pages/EmailBodyEditor.jsx` | "Personalization" score | Number of variables x 15; the code says `mock calculation` | Show the count of variables used |
| 8 | `src/pages/DashboardHome.jsx`, `OverviewDashboard.jsx` | "Accuracy" 81% and 100% for the same account | One is the average AI confidence, the other the share of approved meetings. Neither measures accuracy | Name them "AI confidence" and "Reviewed" |
| 9 | `src/TeamsView.jsx` | "Meeting hours" per person | Typed by the user, not measured | Label as "entered by you" now; calculate in phase 6 |
| 10 | Live contributor wall | GitHub's test account `octocat` is the only entry | A test record in the production database | Delete it. **Needs the owner's approval** because it is live data |
| 11 | `src/CollaboratorNetwork.jsx` | "Endorsed by core" | Fixed text | Remove |

## Dead buttons and "coming soon"

| Where | What | Fix |
|:--|:--|:--|
| `src/LedgerSpreadsheet.jsx` | "Ask AI" only shows "AI assistance is coming soon" | Remove until it exists |
| `src/settings/IntegrationsSection.jsx` | "More Integrations: Slack, Zapier" | Remove |
| `src/KnowledgeBase.jsx` | "Phase 1 Ingestion Engine", "vector registry" | Say what it does: search your documents |

## Defects found on the way

| Where | Defect |
|:--|:--|
| `src/App.jsx` auth listener | A second tab wipes unsaved typing in the first |
| `src/App.jsx` `fetchAlerts` | Alerts already on screen stay when the server returns an empty list |
| `src/App.jsx` | Two log messages say "using mock data". No mock data is used; the text is wrong |
| `src/LedgerSpreadsheet.jsx` page | The cell box shows `A1:NaN` when the page opens |
| `src/pages/UnsubscribeView.jsx` | Menu links are unstyled |
| `src/pages/PublicFormView.jsx` | Submit button is unstyled |

## Checked and fine

- **Demo mode** shows empty screens and saves nothing. It has no invented records. Recommendation: keep it, but rename it "Look around without an account".
- **Example text inside empty input boxes** ("e.g. Weekly sync") is normal help text, not data.
- `server/tests/`, `e2e/` and `DEV_MOCK_UID` in `server/middleware/auth.js` are for tests and local development. The last one is refused in production.
- The GitHub panel in the recruiter page reads GitHub's public API live.

## Rule from now on

Each number on a page must come from a stored record or a calculation on stored records. If there is no data, the page says so and offers the next step. Phase 0 adds an automated check for the words found above.


---
[Back to the plan index](./README.md)
