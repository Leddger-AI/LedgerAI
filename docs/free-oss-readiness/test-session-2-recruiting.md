# Test session 2: recruiting and templates

**Branch:** `claude/test-2-recruiting-dd7f28` (cut from `feat/free-oss-readiness`). **Ports:** backend 5001, frontend 5174.

**Rules followed:**
- Signed in only as the QA account. Every record created here starts with `S2 `.
- No email was sent:
  - The backend ran with a disabled Gmail refresh token.
  - The QA account has no connected email accounts.
  - The Meet invite box was unticked.
  - Bulk Campaign's Launch was never clicked.
- Nothing was pushed and no migrations were run.

**Checks on every screen:**
- **Widths:** 375 / 768 / 1024 / 1280 px. Nothing past the right edge, no sideways scrolling of the page, no squashed text.
- **Controls:** each one has a label and works from the keyboard.
- **Stored data:** confirmed through the API with the session token.

**Result:** every screen in the brief was tested. 30 fixes, one commit each. Jest passes (323/323), `npx eslint .` reports 0 errors (35 old warnings), and `npm run build` succeeds.

| Screen | What was tested | Result | Bugs found → fix commit |
|---|---|---|---|
| Student builder | Add, remove, reorder blocks (mouse and keyboard); inspector edit; save draft, then update draft; API check; 4 widths | Pass after fixes | Inspector overlapped the preview at 993–1439 px → `0e7bc5c`; arrow keys scrolled the page instead of moving the block → `f13ca46`; toggles, device buttons and Form Title not keyboard/label accessible → `3d7270a` |
| Employee builder | Toggles, save, API check, 4 widths | Pass after fix | Department shown twice in the preview → `b03d1b4` |
| Team builder | Toggles; dropdown departments (added and removed `S2 Dept`, list restored); save; API check; 4 widths | Pass after fix | Lead rule, team size, prefix and department controls unlabelled → `e7f1d78` |
| Drafts | Publish with expiry, schedule, cancel schedule, filters, copy link, 4 widths | Pass after fixes | Picked date saved as the day before in time zones ahead of UTC (IST) → `e2f9876`; cards and filters not keyboard-usable, icon buttons unnamed → `6a3f404`; past-expiry links still badged Active → `f69c89f` |
| Active links | List, field preview, copy link, 4 widths | Pass after fixes | Scheduled forms listed as live → `bb70ab1`; Employee and Team forms showed no fields → `c90dcd9`; 2 px overflow → `8efd243` |
| Scheduled forms | Shows go-live time, cancel, 4 widths | Pass after fixes | API left out `goesLiveAt` (Jest test added) → `ab58d0a`; link field and copy button unlabelled → `3861a52`; overflow at 375 px → `8efd243` |
| Preview Studio | Draft selector, block edit, theme edit, autosave checked via API, 4 widths | Pass after fixes | Selector unlabelled → `4b73e88`; **data loss:** a theme-only autosave sent the old blocks back and undid the previous block edit → `c0290a2` |
| Public form (logged out) | Required fields; browser and server validation messages (missing name, missing email, invalid email); submit → "Application received"; expired link returns 410; 4 widths | Pass | None. Submission and candidate `S2 Candidate One` confirmed via `/api/submissions` and `/api/candidates`. |
| Sourcing | Counts (2 live of 4, 2 submissions, 2 profiles); search; open candidate; status new → screening (API confirmed); application history with field labels; 4 widths | Pass after fix | Copy Link offered on draft and expired forms → `50dc1d5` |
| Meet | Schedule with invite unticked (`inviteSent:false`); `.ics` content (DTSTART, room, attendee); copy link; complete (API confirmed); 4 widths | Pass after fixes | Row actions ran past the edge at 375 px → `4a55938`; time sent without a zone, so a UTC server would book 10:00 IST at 10:00 UTC → `05e0df0`; `PATCH /api/interviews/:id` stored any status, e.g. `"bogus"` (Jest test added) → `377a978` |
| Template analytics | KPIs vs real data; templates table; S2 Student detail (completion rates, raw submissions); 4 widths | Pass after fixes | Active Links counted an expired form, which also showed as Active (Jest test) → `6621212`; custom block fields missing and a block UUID used as a column header (Jest test) → `3266e8f`; date range select unlabelled → `b881e7f` |
| Recruiting analysis | Candidates 2, hired 0, hire rate 0%, interviews scheduled 1; stage chart; 4 widths | Pass | None. All numbers match the stored candidates and interviews. |
| Recruiter `/recruiter` | Form customizer, access code, paste and decrypt submission, GitHub panel (`octocat`, real public data), invite drawer, 4 widths | Pass after fixes | White text on the cream texture (unreadable) → `3961a13`; **sample data:** a code inserted a made-up candidate (score 98, hard-coded GitHub user), and the key was lost on reload → `2fc63a7`; "Invitation Sent!" / "Campaign Triggered!" shown without sending anything → `1c87291`; toggles unnamed with no on/off state → `867e94c`; cards cut off at 375 px → `03626cd` |
| Student portal `/candidate-flow` | Code check, form, submit, encrypted payload, 4 widths | Pass after fixes | Claimed the application was "delivered to the recruiter" (nothing is uploaded) → `2fc63a7`; labels not tied to inputs → `867e94c`; GitHub row overflowed at 375 px → `03626cd` |
| Roster Studio | Import `.xlsx`; save to cloud as `S2 Roster`; reload; load from cloud (cells confirmed via API); 4 widths | Pass after fix | Dialog close was a bare icon (no keyboard); file-name field unlabelled → `a5a8317` |
| Bulk Campaign | Import `.xlsx` (2 rows); grid; template select; **Launch not clicked**; 4 widths | Pass after fixes | Template select unlabelled → `62b4553`; toolbar made the page scroll 187 px sideways at 375 px → `174d766` |

## Records created (all prefixed `S2`)

- **Drafts:** S2 Student Form, S2 Employee Form, S2 Team Form.
- **Submission and candidate:** `S2 Candidate One` (status: screening).
- **Interviews (both completed):** `S2 Candidate One`, `S2 TZ Check`.
- **Spreadsheet:** `S2 Roster`.

Team departments were restored to `Engineering, QA`. No record created by someone else was changed or deleted.

## Problems noticed, not fixed

These are features, design decisions or bigger changes, not small fixes.

**Templates**
- The Employee and Team builders are toggle-only: no blocks, inspector or reordering.
- The Employee builder has no LinkedIn toggle, although the field registry includes it.
- After saving, the Employee and Team save buttons still say "Save as Draft" (Student switches to "Update Draft").
- Keyboard reordering inside the device frame's own scroll box still behaves oddly (dnd-kit).
- In Studio, a Team Department block shows as a text field even in dropdown mode.
- The Student builder's default email format hard-codes `@[branch].sreenidhi.edu.in`.

**Status and expiry**
- A link past its expiry keeps `status: active` in Supabase until its public URL is requested.
- The MongoDB analytics copy never updates. Analytics now derive the status from `expiresAt`.

**Sourcing and Meet**
- Sourcing's candidate detail panel and search box are unstyled (plain browser controls).
- Meet doesn't link interviews to candidates: `candidateId` is always null, even when the email matches a candidate.
- Meet clears the form without an error if scheduling fails.
- Interviews whose date has passed stay under "Upcoming".

**Recruiter and Student portal**
- ~~The access-code flow is browser-only, payloads move by copy and paste, and the key is derived from the code.~~ **Fixed after the session:** codes and their field settings now live on the server, and applications are delivered through the API. Each code has its own RSA-OAEP-3072 key pair made in the recruiter's browser. Candidates encrypt with AES-256-GCM and wrap that key with the public key, so the server stores only ciphertext. The private key stays in the recruiter's browser, with a download/import backup. Covered by API tests RC1–RC5 and checked end to end in the browser.
- The portal never renders the resume upload, although the recruiter's preview shows one.

**Analytics**
- The CSV export of template submissions still uses raw field IDs as headers (the PDF now uses labels).
