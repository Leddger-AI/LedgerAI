# 06 — Operations Runbook

What to configure and run when deploying this version.

---

## 1. Environment variables

### Backend (`server/.env` locally, Render dashboard in production)

| Variable | Required | Purpose |
|:--|:-:|:--|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Yes | Database and auth verification |
| `MONGODB_URI` | Yes | Projects, budgets, campaigns, Knowledge Base, spreadsheets |
| `ENCRYPTION_KEY` | Yes | 64 hex chars (32 bytes): encrypts email credentials, signs unsubscribe links |
| `FRONTEND_URL` | Yes (prod) | Links in emails; **also the CORS fallback in production** |
| `CORS_ORIGINS` | Recommended | Comma-separated allowed origins; overrides the `FRONTEND_URL` fallback |
| `NODE_ENV=production` | Prod | Enables the CORS restriction |
| `GEMINI_API_KEY` | Optional | AI suggestions and Q&A; without it the keyword matcher is used |
| `GEMINI_MODEL` | Optional | Put a specific model first (default `gemini-flash-lite-latest`, then `gemini-flash-latest`) |
| `GEMINI_TIMEOUT_MS` | Optional | Per-model timeout, default 8000 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | For email | Gmail OAuth sender |
| `GOOGLE_EMAIL` | For email | Sender address — **replace the `your_email@gmail.com` placeholder** |
| `EMAIL_TRANSPORT=gmail_api` | Render Free | Render Free blocks SMTP ports; send over HTTPS instead |
| `GOOGLE_DRIVE_REDIRECT_URI` | For Drive | e.g. `https://<backend>/api/google-drive/callback` |
| `CLOUDINARY_CLOUDNAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECREAT` | For avatars | Note the existing spelling `SECREAT` |
| `GITHUB_TOKEN` | Optional | Raises GitHub API limits for the contributor wall |

The startup diagnostics print each check; in production a missing CORS setting is now
reported as a failure.

### Frontend (`.env` at the repo root, Netlify in production)

| Variable | Purpose |
|:--|:--|
| `VITE_API_URL` | Backend base URL |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase client (anon key only) |

---

## 2. Database migration (Supabase)

Run once in the Supabase SQL editor (already in `server/supabase_schema.sql`):

```sql
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS timezone TEXT;
```

Better, run the whole of `server/supabase_schema.sql`: it is safe to run again on an existing
database. It also adds the two columns Google Calendar import needs and stops signed-in
users from changing their own security-code records. In Supabase, turn on **Authentication →
Allow manual linking** so people can add GitHub or Google sign-in from Settings.

Without it, profile saves still succeed but the timezone isn't stored and the page shows a
warning.

---

## 3. Legacy budget migration

Budgets saved before this release were dollars; they are now read as hours. Convert them
exactly (`hours = dollars ÷ owner's default rate`, or $75):

```bash
cd server
# 1. Dry run — lists every change, writes nothing
node scripts/migrate-legacy-budgets.js --before 2026-12-13T00:00:00Z
# 2. Apply — once only (a marker in the `migrations` collection blocks re-runs)
node scripts/migrate-legacy-budgets.js --before 2026-12-13T00:00:00Z --apply
```

Set `--before` to the moment this version went live **in that environment**. Budgets
changed after it are already hours and are skipped. Back up MongoDB first.

Local dry run on 12 Dec 2026 with cutoff `2026-12-11T18:00:00Z` found one dollar budget
($9,000 at $75/h → 120 h) and correctly skipped the QA account's new hour budgets.

---

## 4. CI and keep-alive

| Workflow | Trigger | Setup |
|:--|:--|:--|
| `.github/workflows/ci.yml` | Pull requests, pushes to `main` | None. Runs `npm run lint`, `npm run build`, backend tests |
| `.github/workflows/keep-alive.yml` | Daily 06:17 UTC, or manual | Add repository secret `KEEPALIVE_URL` = `https://<backend>/api/keep-alive` |

The keep-alive job retries three times with a 120 s timeout to allow a sleeping Render
instance to wake. Without the secret it exits successfully and does nothing.

---

## 5. Release checklist

- [ ] CI green on the PR
- [ ] `NODE_ENV=production` and `CORS_ORIGINS` (or `FRONTEND_URL`) set on the backend
- [ ] `GOOGLE_EMAIL` set; `EMAIL_TRANSPORT=gmail_api` on Render Free
- [ ] `profiles.timezone` migration run
- [ ] Supabase redirect URLs include the production frontend
- [ ] Legacy budget migration: dry run reviewed, then applied with the deploy time
- [ ] `KEEPALIVE_URL` secret added; run the workflow manually once
- [ ] Smoke test: sign in, add a meeting, set a time budget, submit a public form
