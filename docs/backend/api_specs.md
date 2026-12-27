# API Endpoints Specification

Below are the HTTP endpoints exposed by the Leddger AI backend server (default: `http://localhost:5000`).

> **Migration Note:** The backend has been migrated from Python/FastAPI to Node.js/Express. Authentication has been migrated from Firebase Admin SDK to Supabase JWT verification. All `Authorization: Bearer` headers now expect a Supabase access token (not a Firebase ID token). See [Supabase Auth — Backend](../migration/supabase-auth-backend.md) for details.

---

## 📅 1. Calendar & OAuth Endpoints

### `GET /api/calendar/events`
* **Description**: Fetches Google Calendar events from the past 7 days, calculates costs, and applies AI classifications.
* **Query Parameters**:
  * `google_token` (String, required): Google OAuth Access Token (provider token from Supabase session).
* **Headers**:
  * `Authorization: Bearer <Supabase_Access_Token>` (required).
* **Response (JSON)**:
  ```json
  {
    "status": "success",
    "events": [
      {
        "eventId": "event_id_xyz",
        "title": "Phoenix Database Upgrade Migration",
        "description": "Postgres schema changes",
        "startTime": "2026-06-20T10:00:00Z",
        "endTime": "2026-06-20T11:00:00Z",
        "durationMinutes": 60,
        "attendees": [{"email": "dev@example.com", "name": "Developer", "response": "accepted"}],
        "aiProject": "Project Phoenix",
        "aiConfidence": 92,
        "aiReasoning": "Matching database keyword detected.",
        "cost": 75.0,
        "requiresHumanReview": false
      }
    ]
  }
  ```

### `GET /api/github/callback`
* **Description**: Callback landing URL for GitHub App installation. Exchanges code for token and redirects.
* **Query Parameters**:
  * `code` (String, required)
  * `state` (String, optional)
  * `installation_id` (String, optional)

---

## 👤 2. User Profile Endpoints (Supabase)

### `GET /api/user/departments`
* **Description**: Fetches the authenticated user's department list from the Supabase `profiles` table.
* **Headers**: `Authorization: Bearer <Supabase_Access_Token>`
* **Response**: `{ "departments": ["Engineering", "Marketing"] }`

### `POST /api/user/departments`
* **Description**: Updates the user's department list in the Supabase `profiles` table.
* **Headers**: `Authorization: Bearer <Supabase_Access_Token>`
* **Request Body**: `{ "departments": ["Engineering", "Marketing"] }`

---

## 📝 3. Form Drafts Endpoints (Supabase)

### `POST /api/drafts` (Protected)
* **Description**: Creates a new form draft in the Supabase `form_drafts` table.
* **Headers**: `Authorization: Bearer <Supabase_Access_Token>`
* **Request Body**: `{ "title": "Team Builder", "config": { ... }, "templateType": "team" }`. The title has 1 to 200 characters; the type is `student`, `employee`, `team` or `unknown`.
* **Response**: `{ "draftId": "uuid", "draft": { ... } }`

### `GET /api/drafts` (Protected)
* **Description**: Lists all drafts for the authenticated user from Supabase.
* **Headers**: `Authorization: Bearer <Supabase_Access_Token>`
* **Response**: `{ "drafts": [{ "draft_id": "...", "title": "...", "status": "draft", ... }] }`

### `GET /api/drafts/answers` (Protected)
* **Description**: How many answers each of the user's forms has, and when the last one came. Forms without answers are left out.
* **Response**: `{ "answers": { "<draftId>": { "count": 3, "lastAt": "2026-12-24T10:00:00Z" } } }`

### `PUT /api/drafts/:draftId/end` (Protected)
* **Description**: Closes a live form at once. Its status becomes `expired`. Returns 404 if the form is not live.

### `DELETE /api/drafts/:draftId` (Protected)
* **Description**: Deletes a draft from Supabase.
* **Headers**: `Authorization: Bearer <Supabase_Access_Token>`

### `PUT /api/drafts/:draftId/activate` (Protected)
* **Description**: Activates a draft by setting an expiration timestamp.
* **Headers**: `Authorization: Bearer <Supabase_Access_Token>`
* **Request Body**: `{ "expiresAt": "2026-12-31T23:59:59Z" }`

### `GET /api/forms/:draftId` (Public)
* **Description**: Fetches a draft by ID for public form rendering. Returns 404, 403 or 410 with a `reason`: `missing`, `closed` (not published), `early` (with `opensAt`) or `ended`. Never cached.
* **Response**: `{ "draft": { "title": "...", "config": { ... } } }`

### `POST /api/forms/:draftId/submit` (Public)
* **Description**: Submits form data to the Supabase `form_submissions` table and triggers email notification.
* **Request Body**: `{ "field1": "value1", "field2": "value2" }`

---

## 📊 4. Spreadsheet Endpoints (MongoDB)

> All endpoints require `Authorization: Bearer <Supabase_Access_Token>`. Spreadsheet data is stored in MongoDB.

### `GET /api/spreadsheets`
* **Description**: Lists all saved spreadsheets for the user (without sheet data).
* **Response**: `{ "spreadsheets": [{ "_id": "...", "name": "...", "updatedAt": "...", "createdAt": "..." }] }`

### `GET /api/spreadsheets/:id`
* **Description**: Loads a specific spreadsheet with full FortuneSheet data.
* **Response**: `{ "spreadsheet": { "_id": "...", "name": "...", "sheets": [...], ... } }`

### `POST /api/spreadsheets`
* **Description**: Saves a new spreadsheet. Enforces 20-file limit. A name that is in use answers `409`, unless `"replace": true` is sent.
* **Request Body**: `{ "name": "Q4 Team Roster", "sheets": [...] }`
* **Response (success)**: `{ "message": "Spreadsheet saved", "spreadsheet": { ... } }`
* **Response (limit reached — 409)**: `{ "error": "You can keep 20 files. Delete one in Files to save another.", "limit": 20 }`

### `PUT /api/spreadsheets/:id`
* **Description**: Updates an existing spreadsheet by ID.
* **Request Body**: `{ "name": "Updated Name", "sheets": [...] }`

### `DELETE /api/spreadsheets/:id`
* **Description**: Deletes a spreadsheet from MongoDB.
* **Response**: `{ "message": "Spreadsheet deleted successfully" }`

### `GET /api/spreadsheets/count`
* **Description**: Gets the current count and limit info.
* **Response**: `{ "count": 15, "limit": 20 }`

---

## 📅 5. Meetings Endpoints (Supabase)

> All endpoints require `Authorization: Bearer <Supabase_Access_Token>`.

### `GET /api/meetings`
* **Description**: Fetches all meetings for the user, ordered by creation date (newest first).
* **Response**: `{ "meetings": [{ "id": "...", "title": "...", "start_time": "...", ... }] }`

### `POST /api/meetings`
* **Description**: Saves a new meeting to Supabase.
* **Request Body**: `{ "title": "...", "startTime": "...", "endTime": "...", "durationMinutes": 60, "attendees": [...], "aiProject": "...", "aiConfidence": 92, "requiresHumanReview": false }`

### `DELETE /api/meetings/:id`
* **Description**: Deletes a meeting by UUID.
* **Response**: `{ "message": "Meeting deleted" }`

---

## 🔔 6. Alerts Endpoints (Supabase)

> All endpoints require `Authorization: Bearer <Supabase_Access_Token>`.

### `GET /api/alerts`
* **Description**: Fetches all alerts for the user, ordered by creation date (newest first).
* **Response**: `{ "alerts": [{ "id": "...", "type": "danger", "title": "...", "description": "...", "resolved": false }] }`

### `POST /api/alerts`
* **Description**: Creates a new alert.
* **Request Body**: `{ "type": "danger", "title": "...", "description": "..." }`

### `PUT /api/alerts/:id/resolve`
Send `{ "resolved": false }` to open the alert again.
* **Description**: Marks an alert as resolved.
* **Response**: `{ "alert": { ... "resolved": true } }`

### `DELETE /api/alerts/:id`
* **Description**: Deletes an alert.
* **Response**: `{ "message": "Alert deleted" }`

---

## 📚 7. Knowledge Base, Recruiting Numbers and Export (all Protected)

Code: `server/routes/knowledge.js` and `server/routes/insights.js`. Errors are `{ "error": "..." }` with a sentence that can be shown to the user.

### `GET /api/kb/documents`
* **Response**: `{ "documents": [{ "document_id", "source_type": "file" | "slack", "file_name", "created_at" }], "ai": true }`. `ai` is true when there is a Gemini key: `GEMINI_API_KEY` on the server, or the header `X-Gemini-Api-Key`.

### `GET /api/kb/documents/:id`, `DELETE /api/kb/documents/:id`
* **Response**: `{ "document": { ..., "text" } }` or `{ "deleted": true }`. `404` when the document does not exist or belongs to somebody else.

### `POST /api/kb/ingest/file`
* **Request Body (Multipart Form)**: `file`, up to 5 MB.
* **Response**: `201` with `{ "document" }`. `409` when a document has the same name, `415` for a file type that cannot be read, `422` when the text cannot be read, `400` when there is no text.

### `POST /api/kb/ingest/slack`
* **Request Body**: `{ "name": "Launch thread", "messages": [{ "user", "text", "ts" }] }`

### `POST /api/kb/ask`
* **Request Body**: `{ "question": "..." }`, up to 1,000 characters.
* **Response**: `{ "by": "ai" | "passages" | "none" | "empty", "ai": "used" | "off" | "failed", "answer", "sources": [{ "document_id", "file_name", "quote", "marks": [[start, end]] }] }`
  * `ai`: Gemini wrote the answer, and names its sources with `[1]`, `[2]`.
  * `passages`: the passages that match, without a written answer.
  * `none`: no answer was found. `empty`: there are no documents.
  * Every `quote` stands in the document word for word.

### `GET /api/analysis/recruiting`
* **Response**: `{ "total", "steps": [{ "id", "reached", "here", "left" }], "rejected", "withdrawn", "daysToHire", "withoutHistory", "interviewsAhead" }`. For each step, `reached` is `here` + `left` + `reached` of the next step.

### `GET /api/export?scope=&format=`
* **Query**: `scope` is `meetings`, `projects`, `candidates` or `team`. `format` is `csv`, `xlsx`, `pdf` or `json`. For `xlsx` the answer is JSON, and the browser makes the workbook from it.
* **Description**: All records, not only the first ones. Each download is noted in the history.

### `GET /api/export/history`
* **Response**: `{ "history": [{ "id", "scope", "format", "rows", "at" }] }`, the last 20.

---

## 🧑‍💼 8. Projects, Team, Candidates and Interviews (all Protected)

### `POST /api/projects`, `PATCH /api/projects/:id`, `DELETE /api/projects/:id`
* `POST` answers `409` when the code or name is taken. `PATCH` accepts `name`, `code`, `lead`, `status`, `description` and `monthlyHours`; a new name is carried over to meetings, splits and the budget.
* `DELETE` answers `409` when the project has meetings, otherwise it also removes its budget.

### `GET /api/team-members`
* Each member has `measured: { hours, monthHours, meetings }`, or `null` without an email. `coverage: { meetings, withEmails }` says how many past meetings list emails. The month is the UTC month.

### `GET /api/team-members/:id/meetings`
* **Response**: the meetings behind the number, `[{ id, title, startTime, minutes }]`.

### `GET /api/candidates/:id`
* **Response**: `{ candidate, applications, interviews, notes }`.

### `POST /api/candidates/:id/notes`, `DELETE /api/candidates/:id/notes/:noteId`
* **Request Body**: `{ "text": "..." }`, 5000 characters at most. **Response**: `{ "note": { id, text, createdAt } }`.

### `GET /api/google-meet/status`, `GET /api/google-meet/auth`, `POST /api/google-meet/connect`, `DELETE /api/google-meet`
* **Status**: `{ available, connected, email, needsReconnect }`. `available` is `false` while the server has no Google client. `auth` answers `{ authUrl }`. Google sends the browser to `/api/google-calendar/callback`, and the page finishes with `connect` (`{ code, state }`).

### `POST /api/interviews`
* **Request Body**: `candidateName`, `scheduledAt`, and optionally `candidateId`, `candidateEmail`, `role`, `interviewer`, `durationMinutes` (15 to 480), `sendInvite`, `timeZone`, `mayRecord` (the invitation then says so) and `meetingUrl` (an own `https://` link). Without `meetingUrl` a Google Meet room is made in the person's connected account.
* **Response**: `{ interview, inviteSent, inviteProblem, candidateStatus }`. `inviteProblem` is `null`, `no_email`, `no_account` or `failed`.

### `PATCH /api/interviews/:id`, `GET /api/interviews/:id/ics`
* `status` is `scheduled`, `completed` or `cancelled`; `rating` is 1 to 5 or `null`; `notes` has 10,000 characters at most. With `status: "cancelled"` and `tellThem: true` the candidate gets an email, and the answer adds `told` and `tellProblem`. The second one downloads the calendar file.

### `GET /api/interviews/:id/calls`, `POST /api/interviews/:id/end-call`
* Who was in the call and when, and ending it for everybody. Only for rooms that LedgerAI made; otherwise `409`.

### `GET`, `POST` and `DELETE /api/interviews/:id/transcript`
* **Request Body**: `{ recordedAt, seconds, fileName, lines: [{ at, who, text }] }`. `at` is in seconds and `who` is `you` or `them`. The same recording sent twice is kept once; a second recording is added below the first.

---

## ✉️ 9. Email (all Protected)

> Drafts, senders and mailings are stored in MongoDB. Nothing is sent without a review.

### `GET /api/email/drafts`, `POST /api/email/drafts`, `PUT /api/email/drafts/:id`
* A draft holds `subject`, `bodyHtml`, `accountId`, `dataSourceSheetId` and `mapping` (`{ variable: column }`, with `_email` for the column of addresses). The list adds `lastSentAt`, which ignores scheduled mailings.

### `GET /api/email/accounts`
* **Response**: `{ accounts: [{ id, email, isDefault, canSend, ... }], appPasswords }`. `appPasswords` is `false` where `EMAIL_TRANSPORT=gmail_api`; there only senders connected with Google can send, and `POST` refuses app passwords with `400`.

### `POST /api/email/preview`
* **Request Body**: `{ draftId, accountId, recipients: [{ email, name, variables }] }`, 500 people at most.
* **Response**: `{ review, from, subject, total, willSend, skipped: [{ email, reason }], missing, blank, emails, leftToday }`. `emails` holds the first three real emails, `missing` the variables nobody has a value for, `blank` those that are empty for some people.

### `POST /api/email/test`
* The same body. Sends one filled-in email to the sender's own address and answers `{ to }`.

### `POST /api/email/send`, `POST /api/email/schedule`
* The body of the preview plus its `review`, a `requestId` (a repeated one sends nothing twice), and `scheduledAt` for the second one. Without `review` the answer is `400`. When the message, the sender or the people changed since, it is `409`.

### `GET /api/email/scheduled`, `PUT /api/email/schedule/:campaignId`, `DELETE /api/email/schedule/:campaignId`
* Lists mailings that wait, changes the time (`{ scheduledAt }`), or cancels one. `skipped` counts people who would be skipped now.

### `POST /api/email/schedule/:campaignId/edit`
* Takes the mailing off the schedule and answers `{ draftId }` with the message to edit.

### `GET /api/email/campaigns`, `GET /api/email/campaigns/:id`
* The list has counts per mailing, not the people. One mailing has `recipients` with a status each, and `retries: [{ _id, createdAt, people }]`.

### `GET /api/email/campaigns/:id/recipients/:recipientId`
* The email this person got or will get, `{ email: { from, to, subject, html } }`.

### `POST /api/email/campaigns/:id/retry`
* **Request Body**: `{ recipientIds, includeUnknown, requestId }`. Only people who did not get the email. Those without a clear answer from the mail server need `includeUnknown: true`.

### `GET /api/email/suppressions`, `POST /api/email/suppressions`, `DELETE /api/email/suppressions/:email`
* People who get no emails. Only entries with the reason `manual` can be removed; others answer `409`.
