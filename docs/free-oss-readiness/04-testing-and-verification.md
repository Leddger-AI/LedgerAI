# 04 — Testing & Verification

How each change was verified, and the bugs that testing itself caught.

---

## 1. Automated tests

| Suite | What it covers | Count |
|:--|:--|:-:|
| `meetingCost.test.js` | Hours, person-hours, minimum attendee, rounding, UTC month at boundaries and in IST | 9 |
| `aiClassifier.test.js` | No projects → no model call; keyword matching on name/code/description; header-based key; timeout fallback; answers outside the user's projects rejected; `Name (CODE)`, lowercase and code-only answers accepted | 13 |
| `documentText.test.js` | Real PDF (generated with pdfkit, parsed in a child Node process), real DOCX (built with JSZip), text normalisation, unsupported types | 4 |
| `legacyBudgetMigration.test.js` | Cutoff required, dry run writes nothing, post-cutoff budgets skipped, owner rate used, second run refused | 4 |
| `api.test.js` additions | Meetings expose hours and no cost; alerts need a title; budgets in hours sync to projects; negative hours rejected; `/api/rates` and `/api/meetings/cost` return 404; profile saves without the timezone column | 6 |

**Totals:** 319 tests in 24 suites, all passing — with the local `.env` and without it
(simulating CI). The scheduler integration test is timing-sensitive and once failed under
full-suite load; it passes on its own and on re-run.

Commands:

```bash
cd server && npx jest --config jest.config.js --ci
npx eslint .          # 0 errors
npm run build
```

---

## 2. Signed-in walkthroughs

All on the QA account, through the real UI at phone width unless noted.

| Flow | Steps | Verified result |
|:--|:--|:--|
| Calendar | Add meeting: 45 min, 3 attendees, project chosen | Stored on the server (10:00 IST → 04:30 UTC, 2.25 person-hours, no cost field); month total 2 h → 4.3 h |
| Time budgets | Set 5 h for a project with 4.3 h used | "4.3 h used of 5 h", 85%, amber |
| Projects | Create project with 12 h budget | Listed; existing project shows 85% matching Time budgets |
| Team | Add member with role and department | Saved; departments come from Settings; no rate column |
| Home | After the above, phone and 1280 px | 5.3 h meeting time, time by project, no currency |
| Live timer | Title, project, 3 attendees, start, save | "Saved to QA Mobile App" |
| Sourcing | Open candidate, change status | Status persisted (`interview`) |
| Meet | Schedule interview without email | Listed with room link and `.ics`; past interview shown |
| Roster Studio | Type in a cell, Save to Cloud | Sheet stored with the cell text |
| AI suggestion (live Gemini) | Classify a related and an unrelated title | Related → user's project at 95% in 0.7 s; unrelated → Unattributed |
| Avatar | Upload a generated PNG, then delete | WebP 3 KB on Cloudinary, profile updated, deleted cleanly |
| Profile | Save name + timezone without the migration | 200 with warning; name saved |
| Public form | Submit while logged out | Submission and candidate created |
| Knowledge Base | Ingest text and Slack, ask | Correct answer with citations |

---

## 3. Layout sweep

A script run in the page visits every dashboard route (37) and records:

1. **Overflow** — elements extending past the page area's right edge (ignoring content
   inside intentional horizontal scrollers);
2. **Page scroll** — whether the page area itself scrolls sideways;
3. **Hidden scrollers** — boxes that scroll sideways, excluding tables, the spreadsheet and
   the data grid, which legitimately do;
4. **Squeeze** — narrow boxes (< 110 px) holding > 30 characters and taller than 140 px,
   which catches text wrapping into one-letter columns.

Check 4 was added after a screenshot at 1280 px showed the template-builder preview
squashed — a case checks 1–3 couldn't see because nothing overflowed.

| Width | Before | After |
|:--|:--|:--|
| 375 px (phone) | Unusable (sidebars covered the page) | 37 / 37 clean |
| 768 px (tablet) | 18 of 28 measured pages overflowed | 37 / 37 clean |
| 1024 px | Not measured | 37 / 37 clean |
| 1280 px | Builder preview squeezed to 89 px | 37 / 37 clean |

The only remaining flag is Roster Studio, whose spreadsheet library positions some of its
own controls off-screen by design.

---

## 4. Performance measurement

Built with `vite build`, then summed the gzipped size of the scripts `index.html` loads
before any route code:

| Build | First-load JS (gzip) |
|:--|:-:|
| Before | ~1.45 MB (entry 248 KB, sheets 1,039 KB, charts 113 KB, vendor 56 KB) |
| Lazy pages only | ~1.18 MB (sheets still preloaded) |
| After chunking fix | **~191 KB** (entry 120 KB, React 71 KB) |

---

## 5. Bugs caught by testing

These were introduced or exposed during the work and found by the checks above, not by
review:

| Found by | Bug | Fix |
|:--|:--|:--|
| Calendar click-through | Length field rejected 45 minutes (`step="5"` with `min="1"`) | `step="1"` |
| Budgets vs Projects | Budget set on Budgets page invisible on Projects; Projects compared all-time hours with a monthly budget | Project list reads the time budget; % uses this month |
| Layout sweep | Builder preview squeezed at 1280 px | Two-column builder layout |
| Layout sweep | Page-specific fixes overridden by lazily-loaded stylesheets | Moved into each page's stylesheet |
| Build analysis | Spreadsheet bundle preloaded through a forced chunk; `/react/` matched `@fortune-sheet/react` | Exact-folder vendor chunk only |
| Live Gemini | Correct answers like "QA Mobile App (QA-APP)" rejected | Tolerant `matchProject()` |
| Meet click-through | Default interview time off by the UTC offset | Local datetime default |
| Running tests without `.env` | 34 tests depended on local secrets | `tests/setupEnv.js` |
| Migration dry run | Would have converted new hour budgets as dollars | Required `--before` cutoff |
| Live timer | Short meetings showed "0 person-hours" | Person-minutes under an hour |

---

## 6. Not verified

| Item | Why | Owner action |
|:--|:--|:--|
| Google / GitHub sign-in round trip | Needs an interactive provider login | Add `http://localhost:5173/**` to Supabase redirect URLs, sign in once |
| Sending email (campaigns, notifications, OTP, interview invites) | Sender not configured; sending needs explicit permission | Set `GOOGLE_EMAIL`, then allow one test send |
| Google Drive connect and export | Needs the owner's consent in Google | Connect in Settings → Integrations |
| CI on GitHub | Workflows run after push | Check the first PR run |
| Browser automation | No e2e suite yet | Planned (doc 05) |
