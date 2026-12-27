# LedgerAI

**One ledger for a team's time and hiring.** LedgerAI shows where meeting time goes, in person-hours, and follows every candidate from the first form to the job.

[Live site](https://leddger-ai.netlify.app) · [Case study](docs/redesign-2027/case-study.md) · [Documentation](docs/README.md)

![The front page of LedgerAI: a black notebook beside the headline](public/landing/share.jpg)

## What it does

**Time**
- Imports meetings from Google Calendar (read only), or you add them by hand or with a timer
- Counts person-hours: 4 people in a meeting of 45 minutes are 3 hours
- Suggests a project for each meeting. What is unclear waits in a queue that works by keyboard alone
- Warns at 80% and 100% of a project's budget in hours

**Hiring**
- Forms with a builder and a public link. Every answer becomes a candidate on a board
- Interviews on Google Meet in your own account, with a calendar invitation, notes, and a recorder for the browser that writes down what was said
- Private applications: encrypted on the candidate's own device, and only the recruiter has the key

**Email**
- Personal emails to a list from Excel, CSV or the built-in spreadsheet
- A review of the real emails before anything is sent, and a result for each address after

**Insights**
- Reports, a hiring funnel, and exports as CSV, Excel, JSON and PDF
- A knowledge base that answers with the source of each answer

LedgerAI counts time, not money, and shows no invented numbers: a page without data says so.

## How it is built

```mermaid
flowchart LR
  B[Browser<br>React 19, Vite] -->|sign in| S[(Supabase<br>accounts, meetings,<br>forms, candidates)]
  B -->|data| A[Server<br>Express 5]
  A --> S
  A --> M[(MongoDB<br>projects, emails, files,<br>documents, job queue)]
  A --> G[Google<br>Calendar, Drive,<br>Gmail, Gemini]
```

| Part | Where |
|:--|:--|
| Pages | `src/pages`, with one folder for each area beside it |
| Shared parts and design tokens | `src/ui`, `src/styles/tokens.css` |
| Server | `server/index.js`, `server/routes`, `server/utils` |
| Planned emails and reports | `server/scheduler.js` |
| Tests | `server/tests` and `e2e` |

The website runs on Netlify (it is [moving to Cloudflare Pages](docs/deployment/production_deployment.md)) and the server on Render. Gemini, Google Drive and Calendar are optional.

## Try it without any account

You need Node.js 22.

```bash
npm install
```

```bash
node e2e/stack.mjs
```

This starts the real server and the real website with stand-ins for Supabase, Google and the mail server, and a database in memory. Nothing leaves your computer, and nothing is kept. Open http://127.0.0.1:5492 and sign in with `owner@e2e.test` and `owner-pass`. The first start downloads a MongoDB program.

## Run it with your own services

1. Create a [Supabase](https://supabase.com) project and run `server/supabase_schema.sql` in its SQL editor.
2. Create a MongoDB database.
3. Copy `server/.env.example` to `server/.env` and fill it in. The file explains each value.
4. Create `.env` in the main folder:

   ```ini
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   VITE_API_URL=http://localhost:5000
   ```

5. Start both parts, then open http://localhost:5173:

   ```bash
   npm run dev
   ```

The key named `SUPABASE_SERVICE_ROLE_KEY` opens every account's data. It belongs only in `server/.env`, never in the website.

## Tests

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run test:e2e
```

The browser tests open every page, check it for accessibility (WCAG 2.2 A and AA) and go through the main journeys, also without a mouse. For their first run, get the browser with `npx playwright install chromium`. All tests run for every pull request, without keys or real data.

## Security

- The server checks the owner of every record. A test with two accounts proves that neither can read or change the other's data.
- Passwords and tokens for sending email are stored encrypted.
- The site's own policy blocks scripts from other places and sending data to unknown addresses.
- Everybody can download their data, and delete it with their account.

## Who built it

| | Role |
|:--|:--|
| [Lakshya Chitkul](https://github.com/ChitkulLakshya) | Full-stack developer |
| [Eeshitha Gone](https://github.com/eesha264) | UI/UX designer |
| [Thanmayee Reddy Kotha](https://github.com/thanmayeereddykotha) | Front-end developer |
| [Prabhakar Aditya](https://github.com/Prabhakar-aditya) | Quality and testing |
| [Prakash](https://github.com/prakash76b) | Brand and motion designer |
| [V Sai Karthik](https://github.com/saikarthik1314) | Researcher |
| [Manasa](https://github.com/manasavadd) | Researcher |

The [history of the code](https://github.com/Leddger-AI/LedgerAI/graphs/contributors) shows who wrote what. The redesign of December 2026 was written with Claude Code, an AI tool; the [case study](docs/redesign-2027/case-study.md) says how.

The code can be read by everybody. It has no licence yet, so please ask before you use it.
