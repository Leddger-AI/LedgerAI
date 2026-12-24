# Downloading and deleting an account

> Rewritten on 24 December 2026 ([phase 10](redesign-2027/phases/phase-10.md)).

Settings, Security offers three things that look different because they are different: **Download a copy**, **Delete my data** (the sign-in stays) and **Delete my account**.

## One list of data

`server/utils/userData.js` lists every table and collection that holds something of a person. The download and both deletions read this list. **A new model with an `ownerUid` must be added there**, or it is left out of both.

## Endpoints

| Method and path | What it does |
|:--|:--|
| `GET /api/user/export` | A JSON file with everything, without passwords and access keys. Parts that could not be read are named in `missing` |
| `POST /api/user/send-otp` | Emails a code. Body: `{ "action": "delete_data" }` or `"delete_account"`. Answers 429 when a code was just sent or after too many wrong ones |
| `DELETE /api/user/data` | Body: `{ "confirmEmail", "otp" }`. Deletes the data and empties the profile |
| `DELETE /api/user/account` | Same body. Also deletes the profile and the sign-in |

Before the data is deleted, access to Google Calendar and Drive is withdrawn at Google. The profile photo is deleted at Cloudinary.

If something could not be deleted, the answer is 500 with `failed`, a list of what is still there. The sign-in is then kept, so that the person can come back and try again.

## In the browser

`src/settings/DeleteDialog.jsx` has three steps: read what is deleted (with the download beside it), type the email address, enter the code. "Cancel" has the focus. Afterwards the choices kept in this browser, such as a Gemini key, are deleted too.

## Environment variables

| Variable | Needed for |
|:--|:--|
| `SUPABASE_SERVICE_ROLE_KEY` | Deleting the sign-in |
| `ENCRYPTION_KEY` | Checking the code |
| `CLOUDINARY_*` | Deleting the photo |
| Email of the server (see `server/.env.example`) | Sending the code |
