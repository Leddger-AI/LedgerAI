# 📊 ai.leddger — HR Cost Intelligence & Meeting Analytics Engine

`ai.leddger` is an AI-powered SaaS analytics dashboard and backend platform designed to track, audit, and analyze the human resource cost burden associated with calendar meetings.

---

## 🎯 Project Overview

*   **What is the project about?** An automated SaaS platform that connects to corporate calendar systems (Google Calendar) to analyze meeting frequencies, durations, and participant list details.
*   **Who is it for?** HR Operations, finance directors, team leads, and executives who need visibility into organizational time expenditure and meeting costs.
*   **What problem does it solve?** It shines a light on "meeting overhead"—the hidden corporate cost sink of unproductive or unattributed calendar hours.
*   **How does it help the user?** By calculating the financial cost of every meeting based on attendees' average rates, classifying meetings into project codes via AI, and highlighting budget anomalies.

---

## 🚀 Key Features

### 1. SaaS Analytics Dashboard UI
*   **KPI Metrics:** Real-time tracking of *Total Meeting Cost* (with dynamic sparklines), *AI Attribution Accuracy*, *Anomalies Detected*, and *Unattributed Hours*.
*   **Visualizations (Recharts):** Expenditure by project (grouped bar chart), top project spend weights, and chronological area charts showing cost trends.
*   **Granular Calendar Ledger:** Table lists recent meetings, showing titles, durations, attendee counts, estimated costs, and AI project tags with options for manual re-tagging.

### 2. Dual-Database Authentication Flow
*   Powered by **Supabase Auth** and **Google OAuth** (redirect-based).
*   Extracts a **Supabase Access Token** (JWT, verifies client identity to the backend).
*   User data (profiles, drafts, submissions, meetings, alerts) stored in **Supabase (PostgreSQL)** with Row Level Security.
*   Spreadsheet data stored in **MongoDB** with a 20-file limit per user.

### 3. AI Cost Attribution Classifier
*   Assigns each meeting to one of the user's own projects: earlier choices first, then project keywords, then (optional) Google Gemini.
*   Uncertain meetings wait in the Attribution Queue for a person. See [Meetings, cost and alerts](docs/migration/meetings-alerts-supabase.md).

### 4. Spreadsheet Cloud Storage with 20-File Limit
*   Save FortuneSheet workbooks to MongoDB cloud storage.
*   Load, update, and delete saved spreadsheets.
*   **20-file limit** per user — when reached, users must export files locally and delete them from the cloud.
*   Export-before-delete flow ensures data is never lost.

### 5. Row-Level Security (RLS)
*   Strict data isolation is enforced at the Supabase (PostgreSQL) database layer.
*   RLS policies ensure users can only access their own profiles, drafts, submissions, meetings, alerts, and candidates.
*   Backend uses a service role key that bypasses RLS for administrative operations.

### 6. Knowledge Base Ingestion API
*   **Document Ingestion:** Processes PDF, DOCX, and TXT files, breaking content into semantic chunks using a custom token-aware `RecursiveTextSplitter`.
*   **Slack Thread Ingestion:** Parses multi-turn conversations, formats timestamps/usernames, and indexes them with AI-generated tag metadata.

---

## 🛠️ Technology Stack

*   **Frontend:** React 19, Vite, Recharts (Charts), Lucide React (Icons), FortuneSheet (Spreadsheet), Vanilla CSS (Glassmorphism & animations).
*   **Auth:** Supabase Auth (Google OAuth redirect flow, email/password).
*   **Backend:** Node.js, Express 5, Supabase JS SDK (JWT verification), Google APIs (Calendar sync), Nodemailer (email notifications).
*   **Databases:** Supabase (PostgreSQL) for user/auth data, MongoDB (Mongoose) for spreadsheet data.
*   **AI:** Google Gemini, optional, called only from the server (project attribution).

---

## ⚙️ Environment Variables

### Frontend `.env` (project root)

```ini
# Supabase (frontend — uses anon key, subject to RLS)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key

# API server URL
VITE_API_URL=http://localhost:5000
```

### Backend `server/.env`

```ini
# Supabase (backend — uses service role key, bypasses RLS)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret-key

# MongoDB (for Spreadsheet storage)
MONGODB_URI=mongodb+srv://your-connection-string

# Server
PORT=5000

# Email (Gmail OAuth2 — for form submission notifications)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REFRESH_TOKEN=your-google-refresh-token
GOOGLE_EMAIL=your-email@gmail.com
```

> **⚠️ CRITICAL:** Never expose the `SUPABASE_SERVICE_ROLE_KEY` in frontend code. Only use `VITE_SUPABASE_ANON_KEY` in the frontend.

---

## ⚡ Quick Start

### Prerequisites

1. Create a Supabase project at [https://app.supabase.com](https://app.supabase.com)
2. Run the SQL schema: copy `server/supabase_schema.sql` into Supabase Dashboard → SQL Editor → Run
   - Upgrading an existing project: run `server/otp_challenges_lockdown_migration.sql` once
   - Also run `server/meeting_cost_migration.sql` once, **before** deploying the server that uses it
   - To import meetings, see [Google Calendar Connect](docs/connections/03-google-calendar-connect.md)
3. Enable Google OAuth in Supabase Dashboard → Authentication → Providers → Google
   - For **Settings → Integrations → Connect**, also turn on **Allow manual linking** in the Authentication settings
4. Configure environment variables (see above)

### Backend Setup
1. The backend is in the `server/` directory and auto-installs via `postinstall`:
   ```bash
   npm install
   ```
2. Start the backend:
   ```bash
   npm run dev:backend
   ```
   Or from the server directory:
   ```bash
   cd server && node index.js
   ```

### Frontend Setup
1. Install dependencies from the root directory:
   ```bash
   npm install
   ```
2. Start the development client:
   ```bash
   npm run dev
   ```
   This runs both frontend (Vite on `http://localhost:5173`) and backend (Node.js on `http://localhost:5000`) concurrently.

### Tests
| Command | What it checks |
|---|---|
| `npm run lint` | Frontend, server and test code |
| `npm test` | Server tests |
| `npm run test:e2e` | Opens every page and runs the main flows in a real browser, against the real API, a temporary MongoDB and a stand-in for Supabase |

The browser tests need Chromium once: `npx playwright install chromium`. All of them also run on GitHub for each pull request.

---

## 📚 Documentation

### Migration Guides
- [Supabase Migration Overview](docs/migration/supabase-migration-overview.md)
- [Supabase Auth — Frontend](docs/migration/supabase-auth-frontend.md)
- [Supabase Auth — Backend](docs/migration/supabase-auth-backend.md)
- [Dual-Database Architecture](docs/migration/dual-database-architecture.md)
- [Spreadsheet Cloud Storage & 20-File Limit](docs/migration/spreadsheet-cloud-storage.md)
- [Meetings, Cost and Alerts](docs/migration/meetings-alerts-supabase.md)
- [Supabase Setup Guide](docs/migration/supabase-setup-guide.md)

### Architecture & Features
- [Authentication Flow](docs/authentication-flow.md)
- [API Endpoints](docs/backend/api_specs.md)
- [Drafts & Email Automation](docs/feature-drafts-and-email.md)
- [Drafts Dashboard Architecture](docs/drafts-dashboard-architecture.md)
- [Frontend Features](docs/frontend/features.md)
- [GitHub Integration](docs/frontend/github_integration.md)
- [Sidebar Architecture](docs/sidebar-architecture.md)
- [UI Layout Refactor](docs/ui-layout-refactor.md)
- [Production Deployment](docs/deployment/production_deployment.md)
