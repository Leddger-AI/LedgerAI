# 03: Google Calendar Connect

Imports a person's meetings, read-only, so their time can be counted in person-hours. It is separate from signing in with Google and from Google Drive: each has its own permission and its own disconnect button.

## Setup, once

1. In Google Cloud, on the project that owns `GOOGLE_CLIENT_ID`: enable the **Google Calendar API**.
2. On the consent screen, add the scope `https://www.googleapis.com/auth/calendar.events.readonly`. Google must review it before the public can use it. Until then only listed test users can connect.
3. On the OAuth client, add the redirect address `<SERVER_URL>/api/google-calendar/callback`.
4. Run `server/supabase_schema.sql` in Supabase **before** deploying the server. It is safe to run again on an existing database.

Optional server settings: `GOOGLE_CALENDAR_REDIRECT_URI` (if the address above is not right) and `CALENDAR_SYNC_EVERY` (default `15 minutes`).

## Connecting

| Step | Where | What happens |
|---|---|---|
| 1 | `src/components/CalendarConnection.jsx` | "Connect Google Calendar" asks `GET /api/google-calendar/auth` for Google's permission page |
| 2 | `server/routes/googleCalendar.js` `/callback` | Google returns a one-time code. The server only passes it back to the site, after the `#` in the address |
| 3 | `CalendarConnection.jsx` | The signed-in page removes the code from the address and sends it to `POST /api/google-calendar/connect` |
| 4 | `server/utils/googleCalendar.js` | The server checks that the request was started by the same person less than 10 minutes ago, then stores the token encrypted in MongoDB |
| 5 | `server/utils/calendarSync.js` | First import |

Step 3 is why nobody can attach their calendar to another person's account by sending them a link.

## Importing

- **Range:** 90 days back, 60 days ahead. Then only changes, using Google's sync token. Everything is read again every 7 days, or when Google says the token has expired.
- **Not imported:** all-day events, events of 24 hours or more, events the person declined, and events with nobody else. Rooms and guests who declined do not count toward the hours.
- **No duplicates:** one row per event, enforced by a unique index on `(user_id, calendar_event_id)`.
- **Cancelled events** are removed. A meeting removed in the app is deleted; only its event ID is kept (`RemovedCalendarEvent`), so it is not imported again.
- **Project:** the project already chosen for a meeting with the same title, otherwise one whose name or keywords match. Unclear ones wait in the Attribution Queue. Nothing is sent to an AI service.
- **Hour budgets** are checked after each import, for the projects it touched.
- **Disconnecting** withdraws the permission at Google and keeps the imported meetings.
- **Problems** create an alert: at once when the person must reconnect, or after three failed updates.
