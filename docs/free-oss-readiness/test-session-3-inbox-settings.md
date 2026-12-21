# Test session 3: Inbox, Knowledge Base, Settings, public pages

Branch `claude/test-3-inbox-settings-4cc829` (from `feat/free-oss-readiness`). Backend on port 5002, frontend on 5175, QA account. Records created are prefixed `S3`. No email was sent.

**Status: partial.** The session hit its usage limit partway through the Knowledge Base. Rows marked *Not tested* are still to do.

Each page was checked at 375, 768, 1024 and 1280 px with an in-page script. It looks for elements past either edge, sideways page scroll, hidden horizontal scrollers, squeezed text, words split across lines, overlapping cards and controls with no accessible name.

| Screen | What was tested | Result | Bug and fix commit |
|:--|:--|:--|:--|
| Inbox → Email automation | Empty states; New template composer; CSV attach (1 row); saved `S3 Hello {{first_name}}`; Send Campaign modal merge preview ("S3 Hello Ada"); send stays disabled with no sender; draft confirmed through `GET /api/email/drafts` (vars `first_name, company`, source `upload`) | Pass after fix | At 375 px the title split as "Automatio/n", the modal footer pushed Cancel past the left edge, and recipient rows made the modal scroll sideways. "Attach file" text was dark grey on navy, and the file inputs could not be reached by keyboard. Unlabeled fields → `da3719f` |
| Inbox → Email body editor | Subject/body editing, `{{` autocomplete, Variables menu into subject, Save Draft; stored HTML confirmed through `GET /api/email/drafts/:id` | Pass after fix | A body suggestion went into the **subject** (stale saved selection) and left "{{fir" behind. Chrome moved the pill out of its paragraph. At ≤1100 px the toolbar overlapped the Check Template card → `a4a88ce` |
| Inbox → Sent | Empty state "No completed campaigns yet." | Pass | — |
| Inbox → Schedule | Empty state with a how-to | Pass | — |
| Inbox → Files | Lists the account's 2 real sheets, search, clear search | Pass after fix | Sort select had no label; clear-search was an svg that keyboard users could not reach → `45e3693` |
| Knowledge Base → uploads | Real PDF (pdfkit), real DOCX, .txt and dropped .txt ingested; PNG → "Unsupported file type ".png". Upload PDF, DOCX, TXT, Markdown or CSV."; 6 MB file | Pass after fixes | A file over 5 MB showed the generic "Failed to ingest file." (server sent `error`, page read `detail`); Jest tests added → `db74df9`. The drop zone ignored dropped files, could not be reached by keyboard, and its labels were not linked → `5de06fd` |
| Knowledge Base → Slack ingest, Q&A with citations, view/delete `S3` doc | — | *Not tested* | — |
| Settings (Profile, Departments, Email, AI keys, Integrations, Appearance, Account & Security) | — | *Not tested* | — |
| Public pages logged out (`/`, `/login`, `/privacy`, `/terms`, `/unsubscribe`, `/welcome`, demo) | — | *Not tested* | — |
| Platform: production CORS, contributor-wall limit, first-load size | — | *Not tested* | — |

## Observations (not changed)

- The Body editor opens with a pre-filled sales outreach template. It is starter text rather than account data, but it may conflict with the "no sample content" direction.
- In the Send Campaign modal, the Sender Account select has no styling (no padding).

## Records left on the QA account

- Email drafts `S3 Hello {{first_name}}` and `S3 Body draft for {{company_name}}`
- KB documents `S3 travel policy.pdf`, `S3 onboarding.docx`, `S3 standup notes.txt`, `S3 dropped.txt`

## Checks after each fix

- Jest: 322/322 passing
- ESLint: 0 errors (35 existing warnings)
- `npm run build`: succeeds
