# Meetings, cost and alerts

How meeting cost is stored and calculated. To connect a calendar, see [Google Calendar Connect](../connections/03-google-calendar-connect.md).

## Tables

Supabase, created by `server/supabase_schema.sql`. For an existing database, run `server/meeting_cost_migration.sql` once, before deploying the server. It can be run again safely. It also turns project names already used on meetings into projects.

| Table | Holds |
|---|---|
| `meetings` | Title, time, attendees, project, `cost`, `rate_details` (every person's rate at that time), `source`, `calendar_event_id` |
| `projects` | The user's own projects, with keywords |
| `team_members` | Name, email, department, optional own rate |
| `alerts` | `dedupe_key` stops the same alert being created twice |

MongoDB holds department and default rates, monthly caps, splits, settings and the encrypted calendar connection.

## Cost

**cost = hours × the sum of each person's hourly rate**, rounded to a cent.

Each person's rate is their own rate (matched by email), else their department's, else the default ($75 until changed). A meeting with no attendees counts as one person.

The server works out the cost and stores it with the rates used. Pages show or add up that number; they never work it out again. A new rate changes planned meetings only. Past ones change only with "Update past meetings" on the Teams page.

"Spent" means meetings that have started this month, in the person's time zone. Later ones are "planned". A split meeting is shared out by percentage, and the parts always add up to the whole.

## Choosing a project

1. The same title was given a project before by this person.
2. The title contains a project's name, code or keyword. If two projects match equally, a person decides.
3. Gemini, only if the person turned it on and the server has `GEMINI_API_KEY`. It receives meeting titles and the project list, never attendees, emails or times.

Anything below the confidence setting goes to the Attribution Queue. One answer there also settles waiting meetings with the same title.

## Alerts

| Alert | When |
|---|---|
| Cap | A project reaches 80%, then 100%, of its monthly cap |
| Expensive meeting | One meeting costs $500 or more (setting), within 7 days of today |
| Calendar | The person must reconnect, or three updates in a row failed |

## Where the code is

`server/routes/meetings.js`, `projects.js`, `googleCalendar.js`; `server/utils/meetingCost.js`, `meetingStore.js`, `meetingTagging.js`, `costAlerts.js`, `calendarSync.js`. On the website, `src/App.jsx` loads the data and `src/utils/meetings.js` prepares it for every page. Tests: `server/tests/meetingCost.test.js` and "meeting cost" in `e2e/flows.spec.js`.
