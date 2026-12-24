# 08 — Analytics Engine, Export Center & Google Drive Sync

> **Status:** Production-Ready | **Files:** [`src/pages/FormAnalyticsPage.jsx`](../../src/pages/FormAnalyticsPage.jsx), [`src/pages/ReportsPage.jsx`](../../src/pages/ReportsPage.jsx), [`src/pages/ExportPage.jsx`](../../src/pages/ExportPage.jsx), [`src/insights/`](../../src/insights), [`src/ui/Chart.jsx`](../../src/ui/Chart.jsx), [`server/utils/analyticsUtils.js`](../../server/utils/analyticsUtils.js), [`server/utils/analyticsExport.js`](../../server/utils/analyticsExport.js), [`server/utils/googleDriveOAuth.js`](../../server/utils/googleDriveOAuth.js), [`server/utils/googleDriveUpload.js`](../../server/utils/googleDriveUpload.js)

---

## 1. Research & Problem Statement
- Form submissions and template configurations live in Supabase PostgreSQL, while deep aggregations, trend series, and field-level completion analytics run efficiently over MongoDB mirrors (`TemplateData`, `TemplateSubmission`).
- Users also need 1-click exports to local files (CSV, XLSX, JSON, PDF), native **Google Sheets** in their Google Drive, and recurring scheduled email reports.

---

## 2. Architecture & Implementation
1. **Analytics Aggregations (`server/utils/analyticsUtils.js`):**
   - Computes overview KPIs, per-template submission counts, daily trend series, type distributions, and field completion/rating breakdowns.
   - Averages only for rating questions; the answers to choice questions are counted.
   - `POST /api/analytics/sync` copies answers that are missing in MongoDB from Supabase. The page calls it when it opens, and scheduled reports do the same before they are written.
2. **Unified Export Center (`src/pages/ExportPage.jsx`, `server/routes/insights.js`):**
   - Exports `meetings`, `projects`, `candidates`, and `team` scopes to **CSV**, **XLSX** (via SheetJS), **JSON**, and **PDF** (via `pdfkit`), all records each time.
   - `GET /api/export/history` lists the last 20 downloads. The files are not kept.
   - Text that a spreadsheet would run as a formula is made harmless (`server/utils/csv.js`).
3. **Google Drive Integration (`server/utils/googleDriveOAuth.js` & `googleDriveUpload.js`):**
   - Uses narrow **`drive.file`** OAuth scope with HMAC-signed `state` parameters (`signDriveState` / `verifyDriveState`), **AES-256-GCM** encrypted token storage (`GoogleDriveToken`), auto-refresh, and direct CSV-to-Google-Sheets upload.
4. **Scheduled Email Reports (`AnalyticsReport` + `server/scheduler.js`):**
   - Runs daily/weekly/monthly Agenda jobs (`send analytics report`) generating PDF/CSV attachments and emailing recipients. Each report has its own job.

---

## 3. API Endpoints & Testing
- **Analytics:** `GET /api/analytics/overview`, `/templates`, `/templates/:draftId`, `/submissions`, `/field-analysis`, `/trends`, `POST /api/analytics/sync`
- **Exports & Reports:** `GET /api/export`, `GET /api/export/history`, `GET /api/analytics/export/overview`, `GET /api/analytics/export/templates/:draftId`, `POST/GET/PUT/DELETE /api/analytics/reports`
- **Google Drive:** `GET /api/google-drive/auth`, `GET /api/google-drive/callback`, `GET /api/google-drive/status`, `DELETE /api/google-drive/disconnect`, `POST /api/analytics/export/overview/drive`, `POST /api/analytics/templates/:draftId/export/drive`
- **Tests:** [`server/tests/analytics.test.js`](../../server/tests/analytics.test.js), [`server/tests/analyticsExport.test.js`](../../server/tests/analyticsExport.test.js), [`server/tests/googleDriveToken.test.js`](../../server/tests/googleDriveToken.test.js), [`server/tests/insights.test.js`](../../server/tests/insights.test.js), [`e2e/insights.spec.js`](../../e2e/insights.spec.js).
