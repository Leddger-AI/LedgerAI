# Test session 1 — Time tracking & workspace

Branch `feat/free-oss-readiness`, QA account only, real UI in the built-in browser,
stored results checked against the API with the session token. Dates: 2026-12-15 → 2026-12-21.

Layout sweep (11 routes: Home, Command Center, Calendar, Live timer, Attribution, Time budgets,
Alerts, Projects, Team, Reports, Export) at **375, 768, 1024, 1280 px**: no element past the right
edge, no page-level sideways scroll, no squeezed text — all clean. Calendar form and the queue's
open Change/Split rows were also checked at 375 px.

| Screen | What was tested | Result | Bug → fix commit |
|:--|:--|:--|:--|
| Sign-in / demo / sign-out | Email sign-in, demo mode (empty states, no API data), sign-out clears storage and guards `/dashboard` | Pass | — |
| Home | Hours total vs API, no `$`, empty states (demo), time-by-project shares | Pass after fix | Shares computed from rounded hours (98/2 instead of 99/1) → `33625e2` |
| Command Center | Range Today/Week/Month/All, accuracy model select (labelled), hours only | Pass after fix | Domain card still said "cost splits, team rates" and listed removed `/api/rates` → `18890bd` (+ Jest test) |
| Calendar | Add 37-min (AI suggest) and 45-min (chosen project) meetings; IST→UTC stored; person-hours; day view; month nav; Today | Pass after fixes | Today not announced / invalid `role="grid"` → `4d5b005`; fast month clicks moved one month → `107f579` |
| Live timer | Start/pause/resume/reset/save, with and without project; start/end stored | Pass after fix | Saved meeting didn't appear in Home/Calendar/alert bell until reload → `c16b491` |
| Attribution Queue | Accept, Change, Split (90% rejected, 60/40 saved), no-projects state (notice, actions disabled) | Pass after fixes | Decided meetings never left the queue (hard-coded 70%) → `ab529d1`; Home "Needs review" stale → `7cad789`; unlabelled selects/inputs → `205e9bd` |
| Time budgets | Set 4.5 h (83% amber), 3 h (124% red "Over budget"), delete | Pass after fixes | Next-month meetings counted this month (false 100% alert) → `a684874` (+ tests); 99.5–99.9% shown as 100% → `0e8318c` (+ test) |
| Alerts | 100% alert created when a meeting pushed Phoenix over; resolve persists | Pass after fix | Identical "Mark resolved" names → `6010b1f` |
| Projects | Create (6 h), inline edit via Enter (7.5 h, focus, Escape cancels), % equals Time budgets | Pass after fixes | Deleted budget lingered (stale project field) → `f2b4ac7` (+ test); different month window / rounding vs Time budgets → `77ff3e1` |
| Team | Add, edit hours (Enter), remove, department filter | Pass after fix | Removing last member of filtered dept left empty table → `ad79755` |
| Reports | Project, date range, confidence filters vs stored meetings | Pass after fix | Date ranges included meetings scheduled later → `050a0ec` |
| Export | Meetings as CSV/JSON/Excel/PDF, Projects and Team as CSV, captured in-page (no files saved); person-hours sum vs Home | Pass after fixes | No attendees/person-hours in meetings export → `74defee` (+ test); projects export used stale project budget (Phoenix 0, deleted 12) → `5828cf4` (+ test) |

Also: `chore(lint): ignore .claude worktrees` → `b3d4575`.

## Not verified / open notes

- Candidates export not checked (recruiting scope; session 2). PDF checked as a valid file only, not visually.
- Splits are stored but budgets/reports attribute the whole meeting to the largest part (design gap).
- A project chosen by the user is shown as "100% AI confidence" (copy).
- `/api/team-members` still returns a legacy `rate` field for an old member (not shown in UI).
- A legacy "$160" alert (pre-migration data) still appears in the Resolved list until the owner runs the migration.
- Lowering a budget doesn't raise an alert (known gap, roadmap item).
- Google/GitHub sign-in not tested (needs provider login).

Checks after the last fix: 326 Jest tests pass, ESLint 0 errors, `npm run build` succeeds.
