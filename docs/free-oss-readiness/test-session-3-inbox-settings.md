# Test session 3: Inbox, Knowledge Base, Settings, public pages

Branch `claude/test-3-inbox-settings-4cc829` (from `feat/free-oss-readiness`). Backend on port 5002, frontend on 5175, QA account. Records created are prefixed `S3`. No email, test send, OTP or invite was sent. "Delete all data" and "Delete account" were never used.

**Status: complete.** Every screen in the brief was tested. 18 bugs were fixed, each in its own commit.

Each page was checked at 375, 768, 1024 and 1280 px with an in-page script. It looks for:
- elements past either edge;
- sideways page scroll;
- hidden horizontal scrollers;
- squeezed text;
- words split across lines;
- controls with no accessible name.

Keyboard access was checked by hand on the controls that were changed.

| Screen | What was tested | Result | Bug and fix commit |
|:--|:--|:--|:--|
| Inbox → Email automation | <ul><li>Empty states.</li><li>New template composer.</li><li>CSV attach (1 row).</li><li>Saved `S3 Hello {{first_name}}`.</li><li>Send Campaign modal merge preview ("S3 Hello Ada").</li><li>Send stays disabled with no sender.</li><li>Draft confirmed through `GET /api/email/drafts`: vars `first_name, company`, source `upload`.</li><li>Demo mode.</li></ul> | Pass after fixes | <ul><li>At 375 px the title split as "Automatio/n".</li><li>The modal footer pushed Cancel past the left edge, and recipient rows made the modal scroll sideways.</li><li>"Attach file" text was dark grey on navy.</li><li>Keyboard users could not reach the file inputs.</li><li>Several fields had no label.</li></ul>Fixed in `da3719f`.<br><br>In demo mode the drafts list showed a raw "Not authenticated." It now says "Sign in to see your saved drafts." Fixed in `26fd923`. |
| Inbox → Email body editor | <ul><li>Subject and body editing.</li><li>`{{` autocomplete.</li><li>Variables menu into the subject.</li><li>Save Draft; stored HTML confirmed through `GET /api/email/drafts/:id`.</li><li>An empty draft can't be saved (2 drafts before and after).</li></ul> | Pass after fixes | <ul><li>A body suggestion went into the **subject** (stale saved selection) and left "{{fir" behind.</li><li>Chrome moved the pill out of its paragraph.</li><li>At ≤1100 px the toolbar overlapped the Check Template card.</li></ul>Fixed in `a4a88ce`.<br><br>The editor opened with a pre-written sales pitch, which breaks the no-sample-content rule. It now starts empty with a placeholder. Fixed in `5105383`. |
| Inbox → Sent | Empty state "No completed campaigns yet." | Pass | — |
| Inbox → Schedule | Empty state with a how-to | Pass | — |
| Inbox → Files | Lists the account's 2 real sheets, search, clear search | Pass after fix | <ul><li>The sort select had no label.</li><li>Clear-search was an svg that keyboard users could not reach.</li></ul>Fixed in `45e3693`. |
| Knowledge Base → uploads | <ul><li>Ingested a real PDF (pdfkit), a real DOCX, a .txt and a dropped .txt.</li><li>PNG → "Unsupported file type ".png". Upload PDF, DOCX, TXT, Markdown or CSV."</li><li>6 MB file.</li></ul> | Pass after fixes | <ul><li>A file over 5 MB showed the generic "Failed to ingest file.", because the server sent `error` and the page read `detail`. Jest tests added. Fixed in `db74df9`.</li><li>The drop zone ignored dropped files, keyboard users could not reach it, and its labels were not linked. Fixed in `5de06fd`.</li></ul> |
| Knowledge Base → Slack ingest | <ul><li>Pasted a Slack thread JSON with a thread ts.</li><li>Ingested as `slack-thread-1797864080.6480.txt`.</li></ul> | Pass after fix | The JSON textarea text was `#141414` on `#1c1e20`, so it was unreadable. Fixed in `1e4f913`. |
| Knowledge Base → Q&A with citations | <ul><li>Asked about the Orion travel approver → "The travel approver for Orion is Meera Iyer [Source 1: S3 travel policy.pdf]".</li><li>Through the API, a question about the Slack thread → answer citing `slack-thread-…`, source `gemini`.</li></ul> | Pass | — |
| Knowledge Base → view / delete | <ul><li>Opened document details.</li><li>Deleted `S3 dropped.txt`; the API confirmed it was gone.</li></ul> | Pass after fix | <ul><li>Document rows and the trash icon were mouse-only.</li><li>The trash icon had no name.</li></ul>Fixed in `36a797e`. |
| Settings → Profile | <ul><li>Name save ("LedgerAI QA S3", then restored).</li><li>Timezone shows "Profile saved. Timezone was not saved: run the profiles.timezone migration…" (API `timezone` null), as expected.</li><li>Avatar upload (Cloudinary WebP), then Remove → API `avatar_url` null.</li></ul> | Pass after fixes | <ul><li>"Email preferences" (weekly summary, deal updates, product news) only wrote to localStorage, and nothing sends those emails. Removed in `89cd1d9`.</li><li>Field labels were not linked. Fixed in `3caee59`.</li></ul> |
| Settings → Departments | Added `S3 Dept`, saved (API shows it), removed it, saved (API back to `Engineering, QA`) | Pass after fix | <ul><li>The remove buttons had no names.</li><li>The new-department input had no label.</li></ul>Fixed in `3caee59`. |
| Settings → Email configuration | <ul><li>Viewed the empty state.</li><li>Opened Add Email Account and closed it without entering credentials.</li><li>The "AES-256-GCM" claim is backed by `server/utils/crypto.js`.</li></ul> | Pass after fix | None of the form's 8 labels were linked to their fields. Fixed in `1bc04ec`. |
| Settings → AI & GenAI keys | Viewed the threshold slider and the Gemini key field (stored only in the browser, as the page says) | Pass after fix | <ul><li>The slider and key field had no linked labels.</li><li>The slider had no `aria-valuetext`.</li></ul>Fixed in `3caee59`. |
| Settings → Integrations | <ul><li>Drive status `GET /api/google-drive/status` → `{connected:false}`.</li><li>`GET /api/google-drive/auth` returns an accounts.google.com URL with `drive.file` scope, offline access and a state token.</li><li>Consent was not opened.</li></ul> | Pass | — |
| Settings → Appearance | <ul><li>The demo switch toggles by keyboard (Space): it enters demo mode, with demo user "Sarah" and empty screens.</li><li>Switching off returns to `/`.</li></ul> | Pass | — |
| Settings → Account & Security | <ul><li>Sign-out and "Clear this tab" are shown.</li><li>The delete sections reveal only an email box after their checkbox.</li><li>The OTP step was never reached, and nothing was sent or deleted.</li></ul> | Pass after fixes | <ul><li>"Reset App Registry" claimed to reset data, but it only clears what the tab has loaded. Reworded in `89cd1d9`.</li><li>The confirm-email and code labels were not linked. Fixed in `c680100`.</li></ul> |
| Public `/` (landing) | <ul><li>Text scanned for money wording and claims.</li><li>Product tour.</li><li>Contributor wall.</li></ul> | Pass after fixes | <ul><li>Copy said "End-to-end AES encryption" and "military-grade AES … strictly confidential". The code does browser-side AES (crypto-js) with a key derived from the access code. Reworded to say exactly that in `1900ee3`.</li><li>The contributor badge added a made-up 400 to the real count. The join button had no name, and its label was not linked. Fixed in `20d9584`.</li></ul> |
| Public `/login` | Sign-in ↔ sign-up toggle, labels, Google/GitHub buttons present (not used), Try Demo Mode | Pass after fix | The sign-up form still said "By signing in, you agree…". Fixed in `427e919`. |
| Public `/privacy`, `/terms` | Money and claims scan | Pass | — |
| Public `/unsubscribe` | With no token it shows "This unsubscribe link is invalid." and the button is disabled | Pass | — |
| Public `/welcome` | Content scan | Pass | — |
| Demo mode (logged out) | "Try Demo Mode" → empty dashboard, Inbox pages, no money wording | Pass | Raw auth error in Email automation fixed in `26fd923` (see above) |
| Platform → production CORS | <ul><li>Second backend on port 5012 with `NODE_ENV=production`, `FRONTEND_URL=http://localhost:5175`.</li><li>Origin `localhost:5175` → `Access-Control-Allow-Origin` set.</li><li>Origin `evil.example` → no CORS header.</li></ul> | Pass after fix | Blocked origins got an HTML **500** and a stack trace in the log. They now get a JSON 403 `{"error":"Origin not allowed"}`. Jest tests added. Fixed in `7bbd06c`. |
| Platform → contributor-wall limit | <ul><li>Code: `publicRateLimit({ windowMs: 1h, max: 5 })` keyed by IP, counted before validation.</li><li>On the 5012 instance, 6 POSTs with the invalid username `!!s3-invalid` → 400 ×5, then **429**.</li><li>No one was added and GitHub was not called.</li></ul> | Pass | — |
| Platform → first-load size | `npm run build`, files linked from `dist/index.html` | Pass (no regression) | Vite gzip: `index` JS 124.97 KB + `vendor` 74.45 KB + runtime 0.67 KB + CSS 5.69 KB ≈ **206 KB**. The base commit `18890bd`, built the same way, gives 125.04 / 74.45 / 0.67 / 5.69, so this branch did not grow it. The "about 190 KB" estimate was already low on the base branch. |

## Not verifiable here

- **Google consent** (Drive and Calendar connect, Google/GitHub sign-in): only the auth URL was inspected, because finishing consent would link real accounts.
- **Email sending, test sends, OTP delivery and invites**: not run, under the no-email rule. Send Campaign was tested up to the disabled send button.
- **Delete all data / Delete account**: tested only up to the email box shown before the OTP step.

## Observations (not changed, follow-ups)

- **Student Portal (`/candidate-flow`):** it said the application was "safely delivered to the recruiter", but `handleSubmit` only encrypts it in the browser and sends nothing. The copy now says nothing was delivered (fixed in `6c02fba`, checked in demo mode). Both remaining problems were fixed later: applications are now delivered end-to-end encrypted to the recruiter (per-code RSA-OAEP key pair, AES-256-GCM), replacing the guessable `'secret-key-' + code` key.
- **Brand spelling:** "Leddger AI" (login, landing, privacy, terms, emails) and "LedgerAI" / "Ledger AI" (app, welcome page) are both in use.
- **Integrations:** a "More Integrations — Coming Soon" card promises Slack and Zapier.
- **Email automation:** in the Send Campaign modal, the Sender Account select has no styling (no padding).
- **Email body editor:** the placeholder may not come back if a stray `<br>` is left after deleting all the text.
- **Leftover localStorage key:** `led_email_prefs` from the removed email preferences stays in browsers that used it. It is harmless.

## Records left on the QA account

- Email drafts `S3 Hello {{first_name}}` and `S3 Body draft for {{company_name}}`
- KB documents `S3 travel policy.pdf`, `S3 onboarding.docx`, `S3 standup notes.txt` and `slack-thread-1797864080.6480.txt` (the Slack ingest names the file itself)
- Profile name, departments and avatar were restored to how they were before

## Checks after each fix

- Jest: 324/324 passing (322 before the CORS tests were added)
- ESLint: 0 errors (35 existing warnings)
- `npm run build`: succeeds
