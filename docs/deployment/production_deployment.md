# Production Deployment Guide

This guide outlines steps to deploy the Ledger AI application in production, keep the backend active, and launch local environments.

> **Migration Note:** The backend has been migrated from Rust to Node.js/Express. Authentication has been migrated from Firebase to Supabase. See [Supabase Setup Guide](../migration/supabase-setup-guide.md) for Supabase configuration.

---

## 💻 1. The website (Cloudflare Pages)

> **In December 2026 the website moves from Netlify to Cloudflare Pages.** Until the last step below is done, the live site is still https://leddger-ai.netlify.app.

### Why

| Free plan | Publishing | Visitors | A repository of an organization |
|:--|:--|:--|:--|
| Netlify | [300 credits a month, 15 for each published version](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/billing-faq-for-credit-based-plans/); at zero the site goes offline | the same credits | works |
| Vercel | [100 versions a day](https://vercel.com/docs/limits) | [100 GB a month](https://vercel.com/docs/limits/fair-use-guidelines) | their pages disagree: [not at all](https://vercel.com/docs/limits), or [only public ones](https://vercel.com/docs/git); and [no commercial use](https://vercel.com/legal/terms) |
| **Cloudflare Pages** | [500 builds a month](https://developers.cloudflare.com/pages/platform/limits/) | [unlimited](https://pages.cloudflare.com/) | [works](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/) |

Netlify published LedgerAI 19 times in December 2026, which is 285 of the 300 credits. Building every push and every pull request on Cloudflare would have been about 62 builds that month. The 500 are said to be [shared by all projects of an account](https://community.cloudflare.com/t/cloudflare-pages-limits-free-plan/431961/4), so LedgerAI only uses one when somebody publishes.

Cloudflare recommends [Workers](https://developers.cloudflare.com/pages/) for new projects. Pages is still offered and gives the shorter address (`project.pages.dev`), so LedgerAI uses it.

### Saving is not publishing

- Saving to `main` publishes nothing. Cloudflare builds only the branch `live`.
- **To publish:** on GitHub open **Actions → Publish the website → Run workflow**. This moves `live` to the newest version of `main` ([`publish.yml`](../../.github/workflows/publish.yml)). One press is one build. It refuses a version whose tests have not passed.
- Never save to `live` directly. If it holds something that `main` does not, the button stops.
- **To go back** to an earlier version, open the project in Cloudflare, **Deployments**, and choose **Rollback** next to it. This needs no build.

### Set up Cloudflare, once

1. Press the button above once, so that the branch `live` exists.
2. In the [Cloudflare dashboard](https://dash.cloudflare.com/) open **Workers & Pages → Create application**. At the bottom of that page continue to **Pages**, then **Import an existing Git repository** ([Cloudflare's guide](https://developers.cloudflare.com/pages/get-started/git-integration/)).
3. Allow Cloudflare to read the repository `Leddger-AI/LedgerAI`, and only that one.
4. Fill in:

   | Field | Value |
   |:--|:--|
   | Project name | `leddger-ai` (it becomes the address, `leddger-ai.pages.dev`) |
   | Production branch | `live` |
   | Framework preset | None |
   | Build command | `npm run build` |
   | Build output directory | `dist` |

   No settings are needed: the public addresses are in [`.env.production`](../../.env.production) and `src/supabaseClient.js`. A variable with the same name in Cloudflare wins.
5. Save and deploy. Then open **Settings → Build → Branch control** and set the preview branches to **None** ([guide](https://developers.cloudflare.com/pages/configuration/branch-build-controls/)). Without this, every push to any branch is a build.

### Move the address, once

Do these before anybody uses the new address, or signing in fails there. The old address keeps working meanwhile.

1. **Render**, environment of the server: `CORS_ORIGINS` = `https://leddger-ai.netlify.app,https://leddger-ai.pages.dev`.
2. **Supabase**, Authentication → URL Configuration: add `https://leddger-ai.pages.dev/**` to the redirect URLs.
3. Test on the new address: sign in with Google, GitHub and email; open a form; reset a password.
4. **Render**: `FRONTEND_URL` = `https://leddger-ai.pages.dev`. From now on emails and the way back from Google lead there.
5. **Supabase**: change the Site URL to the new address.
6. **Netlify**: send every old address on to the new one. Links to forms and in emails that were sent before still point there, so keep that site. This is one more published version (15 credits).

Everybody signs in once more, because a browser keeps the sign-in for each address separately.

### How the addresses work

`/` is the front page as finished HTML. The addresses in [`public/_redirects`](../../public/_redirects) get the empty page that the app draws into. Everything else gets the same page with the status 404. A new route in `src/App.jsx` also needs a line there; a browser test fails without it. The file has no `/*` rule: Cloudflare applies rules [before it looks for a file](https://developers.cloudflare.com/pages/configuration/redirects/), so every script and picture would be replaced. Both hosts read this file and `_headers`.

### Until the move: Netlify

- It builds `main`: command `npm run build`, directory `dist`.
- A merge that does not change the website is not published ([`netlify.toml`](../../netlify.toml), [`scripts/publish-rule.mjs`](../../scripts/publish-rule.mjs)). The rule compares with the live site, so a version that was missed goes out with the next merge.
- `[skip netlify]` in the title of a merge keeps any other merge from being published.
- After a change of a setting in Netlify itself, such as `VITE_API_URL`, the files are still the same, and the rule would skip "Trigger deploy". Use a [build hook](https://docs.netlify.com/build/configure-builds/build-hooks/): the rule does not stop those.

## 🟢 2. Backend API (Render)

Deploy the Node.js/Express backend as a **Web Service** on Render:
* **Repository**: `LedgerAI`
* **Language**: `Node`
* **Root Directory**: `server`
* **Build Command**: `npm install`
* **Start Command**: `node index.js`
* **Environment Variables**:
  * `SUPABASE_URL`: Your Supabase project URL.
  * `SUPABASE_SERVICE_ROLE_KEY`: Your Supabase service role secret key (NOT the anon key).
  * `MONGODB_URI`: Your MongoDB connection string (for spreadsheet storage).
  * `FRONTEND_URL`: The address of the website. Unsubscribe links and the way back from Google use it.
  * `CORS_ORIGINS`: Every address whose pages may call the server, with commas between them. Without it only `FRONTEND_URL` may.
  * `PUBLIC_API_URL`: The external HTTPS Render API origin used by mailbox one-click unsubscribe. If omitted, Render's `RENDER_EXTERNAL_URL` is used.
  * `ENCRYPTION_KEY`: A stable 64-character hex secret for encrypted sender credentials and signed unsubscribe links.
  * `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Avatar storage credentials.
  * `PORT`: `5000` (or let Render assign it).
  * `GOOGLE_CLIENT_ID`: Google OAuth client ID (for email notifications).
  * `GOOGLE_CLIENT_SECRET`: Google OAuth client secret.
  * `GOOGLE_REFRESH_TOKEN`: Gmail OAuth2 refresh token.
  * `GOOGLE_EMAIL`: The Gmail address sending notifications.
  * `GEMINI_API_KEY`: *(Optional, Google Gemini API key for AI attribution)*.

Before deploying the aligned email worker to an existing database, run
`server/email_send_log_migration.sql` in the Supabase SQL editor. Keep the
Render API service awake: its Agenda worker processes both immediate and
scheduled email campaigns. A sleeping service will delay delivery.

The migration was applied to the configured `Leddger-AI` Supabase project on
30 October 2026. A read-only query confirmed the unique
`idx_email_send_log_campaign_unique` index on `(user_id, campaign_id)`.

Before running migrations or testing a real avatar replacement, verify that
the configured Supabase project is active and that its hostname resolves. The
API must be able to read `profiles`; Cloudinary connectivity alone does not
confirm that an uploaded avatar can be saved to a user's profile.

---

## 🤖 3. Worker monitoring

Scheduled delivery needs an always-on Render compute plan. Render's Free web
services spin down after 15 minutes without inbound traffic and can restart at
other times; a periodic ping is monitoring, not a delivery guarantee. See
[Render's Free service limits](https://render.com/docs/free).

Monitor the email worker health endpoint (HTTP 200 means MongoDB and Agenda are
ready):
   ```text
   https://your-render-app.onrender.com/api/email/worker-health
   ```
Configure alerts for non-200 responses and check a scheduled test campaign
through a backend restart before rollout.

---

## 🖥️ 4. Local Development

To start both frontend and backend dev servers concurrently locally:
1. Configure `.env` (frontend) and `server/.env` (backend) with Supabase and MongoDB credentials.
2. Execute this single command from the project root:
   ```bash
   npm run dev
   ```
3. This runs `vite` (web frontend on `http://localhost:5173`) and `node index.js` (backend API on `http://localhost:5000`) concurrently.

---

## 📦 5. Supabase Setup (Required Before Deployment)

Before deploying, ensure your Supabase project is configured:
1. Create a Supabase project at [https://app.supabase.com](https://app.supabase.com)
2. Run `server/supabase_schema.sql` in Supabase Dashboard → SQL Editor
3. Enable Google OAuth in Authentication → Providers → Google
4. Set the redirect URI to `https://your-project.supabase.co/auth/v1/callback`
5. See [Supabase Setup Guide](../migration/supabase-setup-guide.md) for full instructions
