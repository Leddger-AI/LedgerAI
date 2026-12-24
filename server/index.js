require('dotenv').config();

const initBorder = '='.repeat(55);
console.log('\n' + initBorder);
console.log('  MODULE INITIALIZATION');
console.log(initBorder);

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const verifyToken = require('./middleware/auth');
const { isAdmin } = require('./middleware/admin');
const supabase = require('./supabaseClient');
const Spreadsheet = require('./models/Spreadsheet');
const EmailDraft = require('./models/EmailDraft');
const EmailConfig = require('./models/EmailConfig');
const EmailCampaign = require('./models/EmailCampaign');
const EmailAccount = require('./models/EmailAccount');
const TemplateData = require('./models/TemplateData');
const TemplateSubmission = require('./models/TemplateSubmission');
const { unsupportedRequiredField, validateSubmission, labelledAnswers, candidateIdentity } = require('./utils/publicFormFields');
const AnalyticsReport = require('./models/AnalyticsReport');
const {
  getOverviewStats,
  getTemplatesWithStats,
  getTemplateDetail,
  getTemplateSubmissions,
  getSubmissionTrends,
  getTemplateTypeDistribution,
} = require('./utils/analyticsUtils');
const {
  buildOverviewExportData,
  overviewToCsv,
  overviewToJson,
  buildTemplateExportData,
  templateToCsv,
  templateToJson,
  slugify,
} = require('./utils/analyticsExport');
const { analyzeTemplateGitHub } = require('./utils/githubAnalyzer');
const {
  getAuthUrl,
  signDriveState,
  verifyDriveState,
  exchangeCodeForTokens,
  storeTokens,
  revokeTokens,
  getDriveStatus,
} = require('./utils/googleDriveOAuth');

const { safeFrontendUrl } = require('./utils/frontendUrl');
const { uploadCSVToDrive, uploadJSONToDrive } = require('./utils/googleDriveUpload');
const { encrypt } = require('./utils/crypto');
const { APP_PASSWORD_REFUSED, canSend, buildTransporterFromAccount, resolveEmailAccount } = require('./utils/emailAccount');
const { validateSmtpSettings } = require('./utils/smtpHost');
const { canonicalizeTemplate, isValidEmail } = require('./utils/emailTemplate');
const EmailSuppression = require('./models/EmailSuppression');
const MeetingRate = require('./models/MeetingRate');
const MeetingSplit = require('./models/MeetingSplit');
const ProjectBudget = require('./models/ProjectBudget');
const CalendarConnection = require('./models/CalendarConnection');
const RemovedCalendarEvent = require('./models/RemovedCalendarEvent');
const { logAudit } = require('./utils/audit');
const { sendFormSubmissionEmail, buildSubmissionEmailHtml, sendOtpEmail, escapeHtml } = require('./utils/emailService');
const { createOtpChallenge, verifyOtpChallenge } = require('./utils/otp');
const { scheduleCampaign, cancelScheduledCampaign, stopAgenda, getAgenda, isAgendaReady, scheduleDraftActivation, cancelDraftActivation, scheduleAnalyticsReport, cancelAnalyticsReport } = require('./scheduler');
const { v4: uuidv4, validate: isUuid } = require('uuid');
const { runStartupChecks } = require('./startupCheck');

const app = express();
// CORS: explicit CORS_ORIGINS wins. In production without it, fall back to
// FRONTEND_URL so the API is never open to every website by accident.
// Locally (no NODE_ENV=production) all origins stay allowed for dev.
const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
  : (process.env.NODE_ENV === 'production' && process.env.FRONTEND_URL
    ? [process.env.FRONTEND_URL.replace(/\/+$/, '')]
    : null);
app.use(cors({
  origin: (origin, callback) => {
    if (!allowedOrigins || !origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Gemini-Api-Key'],
  exposedHeaders: ['X-Command-Center', 'X-Task-Id'],
}));
// Spreadsheets and campaigns can be large. Sign-in is checked before the larger
// body is read, so anonymous requests can never use the higher limit.
app.use(
  ['/api/spreadsheets', '/api/email/drafts', '/api/email/send', '/api/email/schedule', '/api/email/preview', '/api/email/test'],
  verifyToken,
  express.json({ limit: '10mb' })
);
app.use(express.json({ limit: '100kb' }));

// ==========================================
// MAIN COMMAND CENTER -> SUB-COMMAND CENTERS
// ==========================================
const MainCommandCenter = require('./core/MainCommandCenter');
const AuthGovernanceCommand = require('./commands/AuthGovernanceCommand');
const CostIntelligenceCommand = require('./commands/CostIntelligenceCommand');
const FormsSourcingCommand = require('./commands/FormsSourcingCommand');
const EmailCampaignsCommand = require('./commands/EmailCampaignsCommand');
const AnalyticsExportCommand = require('./commands/AnalyticsExportCommand');
const KnowledgeResearchCommand = require('./commands/KnowledgeResearchCommand');

const mainCommandCenter = new MainCommandCenter()
  .register(new AuthGovernanceCommand())
  .register(new CostIntelligenceCommand())
  .register(new FormsSourcingCommand())
  .register(new EmailCampaignsCommand())
  .register(new AnalyticsExportCommand())
  .register(new KnowledgeResearchCommand());

app.commandCenter = mainCommandCenter;
app.use(mainCommandCenter.dispatchMiddleware());
mainCommandCenter.mountAll(app, verifyToken);
app.use('/api', require('./routes/googleCalendar'));

// Minimal in-memory rate limiter (no extra dependency) for unauthenticated
// public endpoints. Not distributed-safe, but stops single-source floods.
function publicRateLimit({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref?.();
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const count = (hits.get(key) || 0) + 1;
    hits.set(key, count);
    if (count > max) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    next();
  };
}
const submitLimiter = publicRateLimit({ windowMs: 60 * 1000, max: 30 });

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

const mongoConnectPromise = mongoose.connect(MONGODB_URI)
.then(() => console.log('✅ MongoDB connection established via Mongoose'))
.catch(err => console.error('❌ Failed to connect to MongoDB', err));

mongoConnectPromise
  .then(() => mongoose.connection.readyState === 1 && removeTestContributor(Collaborator))
  .catch(err => console.error('Could not remove the test contributor:', err.message));

let emailWorkerReconciled = false;

// ==========================================
// API ENDPOINTS
// ==========================================

const { pingSupabase } = require('./utils/supabaseKeepAlive');

app.get('/api/email/worker-health', (req, res) => {
  const ready = mongoose.connection.readyState === 1 && isAgendaReady() && emailWorkerReconciled;
  res.status(ready ? 200 : 503).json({ ready });
});

// Keep-alive hook endpoint: pings Supabase with a minimal query so free-tier
// projects never pause due to inactivity, and lets external uptime monitors
// verify both API and Supabase liveness.
app.get('/api/keep-alive', async (req, res) => {
  const result = await pingSupabase();
  res.status(result.ok ? 200 : 503).json(result);
});

// In-process keep-alive timer (every 12h by default) as a belt-and-suspenders
// alongside the Agenda 'supabase keep-alive' job. Unref'd so tests/shutdown exit cleanly.
if (process.env.NODE_ENV !== 'test') {
  const keepAliveMs = Number(process.env.SUPABASE_KEEPALIVE_MS) || 12 * 60 * 60 * 1000;
  setInterval(() => {
    pingSupabase().catch(() => {});
  }, keepAliveMs).unref?.();
}

// Helper: Ensure user profile exists in Supabase
const getOrCreateUser = async (userId, email) => {
  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  
  if (existing) return existing;
  
  const { data: created, error } = await supabase
    .from('profiles')
    .insert({ id: userId, email: email || null, departments: [], role: 'owner' })
    .select('*')
    .single();
  
  if (error) console.error('Error creating profile:', error);
  return created;
};

/**
 * GET /api/user/departments
 * Fetch saved departments for the logged-in user
 */
app.get('/api/user/departments', verifyToken, async (req, res) => {
  try {
    const user = await getOrCreateUser(req.user.uid, req.user.email);
    res.json({ departments: user?.departments || [] });
  } catch (error) {
    console.error('Error fetching departments:', error);
    res.status(500).json({ error: 'Failed to fetch departments' });
  }
});

/**
 * POST /api/user/departments
 * Save or update the list of departments for the logged-in user
 */
app.post('/api/user/departments', verifyToken, async (req, res) => {
  try {
    const { departments } = req.body;
    
    if (!Array.isArray(departments)) {
      return res.status(400).json({ error: 'Departments must be an array of strings.' });
    }

    const { data: profile, error: upsertError } = await supabase
      .from('profiles')
      .upsert({ 
        id: req.user.uid, 
        email: req.user.email,
        departments, 
        updated_at: new Date().toISOString() 
      })
      .select('*')
      .single();

    if (upsertError) throw upsertError;

    res.json({ message: 'Departments saved successfully', departments: profile.departments });
  } catch (error) {
    console.error('Error saving departments:', error);
    res.status(500).json({ error: 'Failed to save departments' });
  }
});

/**
 * GET /api/audit-log
 * Own audit trail, newest first. Append-only, no edit/delete API.
 */
app.get('/api/audit-log', verifyToken, async (req, res) => {
  try {
    const AuditLog = require('./models/AuditLog');
    const limit = Math.min(parseInt(req.query.limit) || 100, 500);
    const logs = await AuditLog.find({ ownerUid: req.user.uid })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    res.json({ logs });
  } catch (error) {
    console.error('Error fetching audit log:', error);
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
});

/**
 * GET /api/user/export (DSR Article 15)
 * One JSON with all user data across Supabase + Mongo.
 */
app.get('/api/user/export', verifyToken, async (req, res) => {
  try {
    const uid = req.user.uid;
    const tables = ['profiles', 'form_drafts', 'form_submissions', 'meetings', 'alerts', 'candidates', 'email_send_log'];
    const dump = {};
    for (const t of tables) {
      try {
        const key = t === 'profiles' ? 'id' : 'user_id';
        const { data } = await supabase.from(t).select('*').eq(key, uid).limit(1000);
        dump[t] = data || [];
      } catch (_) {
        dump[t] = [];
      }
    }
    const AuditLog = require('./models/AuditLog');
    const GoogleDriveToken = require('./models/GoogleDriveToken');
    const [emailDrafts, emailCampaigns, suppressions, rates, audits,
      templates, submissions, splits, budgets, sheets, reports, accounts, driveTokens,
      projects, teamMembers, interviews, knowledgeDocuments, calendarConnections, candidateNotes] = await Promise.all([
      EmailDraft.find({ ownerUid: uid }).lean().catch(() => []),
      EmailCampaign.find({ ownerUid: uid }).lean().catch(() => []),
      EmailSuppression.find({ ownerUid: uid }).lean().catch(() => []),
      MeetingRate.find({ ownerUid: uid }).lean().catch(() => []),
      AuditLog.find({ ownerUid: uid }).sort({ createdAt: -1 }).limit(1000).lean().catch(() => []),
      TemplateData.find({ ownerUid: uid }).lean().catch(() => []),
      TemplateSubmission.find({ ownerUid: uid }).lean().catch(() => []),
      MeetingSplit.find({ ownerUid: uid }).lean().catch(() => []),
      ProjectBudget.find({ ownerUid: uid }).lean().catch(() => []),
      Spreadsheet.find({ ownerUid: uid }).lean().catch(() => []),
      AnalyticsReport.find({ ownerUid: uid }).lean().catch(() => []),
      // Credentials are left out: the file is downloaded and may be shared.
      EmailAccount.find({ ownerUid: uid }).select('-appPassword -refreshToken -clientSecret').lean().catch(() => []),
      GoogleDriveToken.find({ ownerUid: uid }).select('-accessToken -refreshToken').lean().catch(() => []),
      Project.find({ ownerUid: uid }).lean().catch(() => []),
      TeamMember.find({ ownerUid: uid }).lean().catch(() => []),
      Interview.find({ ownerUid: uid }).lean().catch(() => []),
      KnowledgeDocument.find({ ownerUid: uid }).lean().catch(() => []),
      CalendarConnection.find({ ownerUid: uid }).select('-accessToken -refreshToken -syncToken').lean().catch(() => []),
      CandidateNote.find({ ownerUid: uid }).lean().catch(() => []),
    ]);
    dump.emailDrafts = emailDrafts;
    dump.emailCampaigns = emailCampaigns;
    dump.suppressions = suppressions;
    dump.meetingRates = rates;
    dump.auditLog = audits;
    dump.templates = templates;
    dump.templateSubmissions = submissions;
    dump.meetingSplits = splits;
    dump.projectBudgets = budgets;
    dump.spreadsheets = sheets;
    dump.analyticsReports = reports;
    dump.emailAccounts = accounts;
    dump.googleDriveTokens = driveTokens;
    Object.assign(dump, { projects, teamMembers, interviews, knowledgeDocuments, calendarConnections, candidateNotes });
    logAudit(uid, 'dsr.export', 'user', uid, { tables: Object.keys(dump) });
    res.json({ user_id: uid, exported_at: new Date().toISOString(), data: dump });
  } catch (error) {
    console.error('Error exporting user data:', error);
    res.status(500).json({ error: 'Failed to export user data' });
  }
});

/**
 * GET /api/user/retention — jurisdiction policies (static, versioned).
 */
app.get('/api/user/retention', verifyToken, async (req, res) => {
  res.json({
    version: '2026-01',
    policies: [
      { jurisdiction: 'EU/GDPR', unsuccessfulApplicantsMonths: 12, hiredMonths: 36, dsrDays: 30 },
      { jurisdiction: 'US', unsuccessfulApplicantsMonths: 36, dsrDays: 45 },
      { jurisdiction: 'IN/DPDP', unsuccessfulApplicantsMonths: 12, dsrDays: 30 },
    ],
    deleteEndpoints: ['DELETE /api/user/data (keeps auth)', 'DELETE /api/user/account (full erasure)'],
    exportEndpoint: 'GET /api/user/export',
  });
});

/** A stored form as the app receives it. */
const draftView = (d) => ({
  draftId: d.draft_id,
  title: d.title,
  config: d.config,
  templateType: d.template_type,
  status: d.status,
  goesLiveAt: d.goes_live_at || null,
  expiresAt: d.expires_at,
  createdAt: d.created_at
});
const TEMPLATE_TYPES = ['student', 'employee', 'team', 'unknown'];
const isFormTitle = (title) => typeof title === 'string' && title.trim() !== '' && title.length <= 200;

/**
 * POST /api/drafts
 * Create a new form draft (requires auth)
 */
app.post('/api/drafts', verifyToken, async (req, res) => {
  try {
    const { title, templateType } = req.body || {};
    if (!isFormTitle(title)) return res.status(400).json({ error: 'Give the form a title of at most 200 characters.' });
    if (templateType !== undefined && !TEMPLATE_TYPES.includes(templateType)) return res.status(400).json({ error: 'Unknown kind of form' });
    if (req.body.config !== undefined && (typeof req.body.config !== 'object' || req.body.config === null || Array.isArray(req.body.config))) {
      return res.status(400).json({ error: 'config must be an object' });
    }
    const config = sanitizeDraftConfig(req.body.config);

    const draftId = uuidv4();

    const { data: newDraft, error: draftError } = await supabase
      .from('form_drafts')
      .insert({
        draft_id: draftId,
        user_id: req.user.uid,
        title,
        config,
        template_type: templateType || 'unknown',
        status: 'draft',
        expires_at: null
      })
      .select('*')
      .single();

    if (draftError) throw draftError;

    // Sync to MongoDB TemplateData (only created templates, not imported)
    await TemplateData.findOneAndUpdate(
      { draftId: newDraft.draft_id },
      {
        ownerUid: req.user.uid,
        title,
        templateType: templateType || 'unknown',
        config,
        status: 'draft',
        source: 'created',
        expiresAt: null,
      },
      { upsert: true, new: true }
    ).catch(err => console.error('MongoDB sync error (TemplateData):', err));

    res.json({ message: 'Draft created', draftId: newDraft.draft_id, draft: draftView(newDraft) });
    logAudit(req.user.uid, 'draft.created', 'form_draft', newDraft.draft_id, { title });
  } catch (error) {
    console.error('Error creating draft:', error);
    res.status(500).json({ error: 'Failed to create draft' });
  }
});

/**
 * GET /api/drafts
 * Fetch all form drafts for the logged in recruiter
 */
app.get('/api/drafts', verifyToken, async (req, res) => {
  try {
    const { data: drafts, error: draftsError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('user_id', req.user.uid)
      .order('created_at', { ascending: false });
    
    if (draftsError) throw draftsError;
    
    const mapped = (drafts || []).map(draftView);
    res.json({ drafts: mapped });
  } catch (error) {
    console.error('Error fetching drafts:', error);
    res.status(500).json({ error: 'Failed to fetch drafts' });
  }
});

/**
 * GET /api/drafts/answers
 * How many answers each of the person's forms has, and when the last one came:
 * { answers: { [draftId]: { count, lastAt } } }. Forms without answers are left out.
 */
app.get('/api/drafts/answers', verifyToken, async (req, res) => {
  try {
    const answers = {};
    // The database sends at most a part of a long list at once.
    for (let from = 0, total = 1; from < total;) {
      const { data, count, error } = await supabase
        .from('form_submissions')
        .select('draft_id,submitted_at', { count: 'exact' })
        .eq('user_id', req.user.uid)
        .order('submitted_at', { ascending: true })
        .range(from, from + 999);
      if (error) throw error;
      if (!data?.length) break;
      for (const { draft_id: id, submitted_at: lastAt } of data) answers[id] = { count: (answers[id]?.count || 0) + 1, lastAt };
      from += data.length;
      total = count ?? 0;
    }
    res.json({ answers });
  } catch (error) {
    console.error('Error counting answers:', error);
    res.status(500).json({ error: 'The answers could not be counted.' });
  }
});

/**
 * Remove <script>...</script> blocks from any customCSS string found in a
 * draft config (top-level settings.customCSS or theme.customCSS).
 * The frontend also sanitizes at render time — this is defense in depth
 * so stored configs can never carry executable payloads.
 */
function sanitizeDraftConfig(config) {
  const stripScripts = (css) => (
    typeof css === 'string' ? css.replace(/<script[\s\S]*?<\/script\s*>/gi, '') : css
  );
  const clean = { ...config };
  if (clean.settings && typeof clean.settings === 'object') {
    clean.settings = { ...clean.settings };
    if (clean.settings.customCSS !== undefined) clean.settings.customCSS = stripScripts(clean.settings.customCSS);
    if (clean.settings.styles && typeof clean.settings.styles === 'object') {
      clean.settings.styles = { ...clean.settings.styles };
      if (clean.settings.styles.customCSS !== undefined) {
        clean.settings.styles.customCSS = stripScripts(clean.settings.styles.customCSS);
      }
    }
  }
  if (clean.theme && typeof clean.theme === 'object') {
    clean.theme = { ...clean.theme };
    if (clean.theme.customCSS !== undefined) clean.theme.customCSS = stripScripts(clean.theme.customCSS);
  }
  return clean;
}

/**
 * PATCH /api/drafts/:draftId
 * Update an existing draft (title / config / templateType) by its UUID.
 * Only drafts in 'draft' status can be edited — active/scheduled links are immutable.
 * Supabase is the source of truth; MongoDB TemplateData is synced as mirror.
 */
app.patch('/api/drafts/:draftId', verifyToken, async (req, res) => {
  try {
    const { draftId } = req.params;
    if (!draftId || !isUuid(draftId)) {
      return res.status(400).json({ error: 'Invalid draft ID format' });
    }

    const { title, config, templateType } = req.body || {};
    if (title === undefined && config === undefined && templateType === undefined) {
      return res.status(400).json({ error: 'Nothing to update (title, config, or templateType required)' });
    }
    if (config !== undefined && (typeof config !== 'object' || config === null || Array.isArray(config))) {
      return res.status(400).json({ error: 'config must be an object' });
    }
    if (title !== undefined && !isFormTitle(title)) return res.status(400).json({ error: 'Give the form a title of at most 200 characters.' });
    if (templateType !== undefined && !TEMPLATE_TYPES.includes(templateType)) return res.status(400).json({ error: 'Unknown kind of form' });

    const { data: draft, error: findError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('draft_id', draftId)
      .eq('user_id', req.user.uid)
      .single();

    if (findError || !draft) {
      return res.status(404).json({ error: 'Draft not found' });
    }
    if (draft.status !== 'draft') {
      return res.status(400).json({ error: 'Only drafts in draft status can be edited' });
    }

    // Strip <script> blocks from custom CSS before persisting (defense in depth;
    // FormRenderer also sanitizes at render time with DOMPurify).
    const cleanConfig = config === undefined ? undefined : sanitizeDraftConfig(config);

    const updateData = { updated_at: new Date().toISOString() };
    if (title !== undefined) updateData.title = title;
    if (cleanConfig !== undefined) updateData.config = cleanConfig;
    if (templateType !== undefined) updateData.template_type = templateType;

    const { data: updated, error: updateError } = await supabase
      .from('form_drafts')
      .update(updateData)
      .eq('draft_id', draftId)
      .select('*')
      .single();

    if (updateError) throw updateError;

    // Sync to MongoDB mirror. $setOnInsert carries ownerUid (required by the
    // schema) so a missing mirror row inserts validly instead of failing
    // validation and diverging from Supabase forever. NOTE: a path may not
    // appear in both $set and $setOnInsert, so title only goes to
    // $setOnInsert when the PATCH didn't set it.
    const mongoUpdate = { updatedAt: new Date() };
    if (title !== undefined) mongoUpdate.title = title;
    if (cleanConfig !== undefined) mongoUpdate.config = cleanConfig;
    if (templateType !== undefined) mongoUpdate.templateType = templateType;
    const setOnInsert = { ownerUid: req.user.uid };
    if (title === undefined) setOnInsert.title = updated.title;
    await TemplateData.findOneAndUpdate(
      { draftId },
      { ...mongoUpdate, $setOnInsert: setOnInsert },
      { upsert: true }
    ).catch(err => console.error('MongoDB sync error (patch):', err));

    logAudit(req.user.uid, 'draft.updated', 'form_draft', draftId, { title: updated.title });
    res.json({
      message: 'Draft updated',
      draftId: updated.draft_id,
      draft: draftView(updated)
    });
  } catch (error) {
    console.error('Error updating draft:', error);
    res.status(500).json({ error: 'Failed to update draft' });
  }
});

/**
 * DELETE /api/drafts/:draftId
 * Delete a draft
 */
app.delete('/api/drafts/:draftId', verifyToken, async (req, res) => {
  try {
    const { error: deleteError, count } = await supabase
      .from('form_drafts')
      .delete({ count: 'exact' })
      .eq('draft_id', req.params.draftId)
      .eq('user_id', req.user.uid);
    
    if (deleteError) throw deleteError;
    
    if (count === 0) {
      return res.status(404).json({ error: 'Draft not found or unauthorized' });
    }

    // Sync deletion to MongoDB
    await TemplateData.deleteOne({ draftId: req.params.draftId })
      .catch(err => console.error('MongoDB sync error (delete):', err));
    await TemplateSubmission.deleteMany({ draftId: req.params.draftId })
      .catch(err => console.error('MongoDB sync error (delete submissions):', err));

    res.json({ message: 'Draft deleted successfully' });
    logAudit(req.user.uid, 'draft.deleted', 'form_draft', req.params.draftId, null);
  } catch (error) {
    console.error('Error deleting draft:', error);
    res.status(500).json({ error: 'Failed to delete draft' });
  }
});

/**
 * PUT /api/drafts/:draftId/activate
 * Activate a form draft by setting its expiration date
 */
app.put('/api/drafts/:draftId/activate', verifyToken, async (req, res) => {
  try {
    const { expiresAt } = req.body;
    
    if (!expiresAt) {
      return res.status(400).json({ error: 'expiresAt is required' });
    }
    const expiry = new Date(expiresAt);
    if (Number.isNaN(expiry.getTime()) || expiry <= new Date()) {
      return res.status(400).json({ error: 'expiresAt must be a valid time in the future' });
    }

    const { data: draft, error: findError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('draft_id', req.params.draftId)
      .eq('user_id', req.user.uid)
      .single();
    
    if (findError || !draft) {
      return res.status(404).json({ error: 'Draft not found' });
    }
    const unsupported = unsupportedRequiredField(draft.template_type, draft.config);
    if (unsupported) return res.status(400).json({ error: `${unsupported.label || unsupported.id} requires file upload, which is not available yet` });

    const { data: updated, error: updateError } = await supabase
      .from('form_drafts')
      .update({ 
        expires_at: new Date(expiresAt).toISOString(), 
        status: 'active',
        updated_at: new Date().toISOString()
      })
      .eq('draft_id', req.params.draftId)
      .select('*')
      .single();

    if (updateError) throw updateError;

    // Sync status to MongoDB TemplateData (upsert with ownerUid so a missing
    // mirror row is created, not silently skipped)
    await TemplateData.findOneAndUpdate(
      { draftId: req.params.draftId },
      {
        status: 'active',
        expiresAt: new Date(expiresAt),
        $setOnInsert: { ownerUid: req.user.uid, title: updated.title },
      },
      { upsert: true }
    ).catch(err => console.error('MongoDB sync error (activate):', err));

    res.json({ 
      message: 'Draft activated', 
      draft: draftView(updated)
    });
  } catch (error) {
    console.error('Error activating draft:', error);
    res.status(500).json({ error: 'Failed to activate draft' });
  }
});

/**
 * PUT /api/drafts/:draftId/end
 * Close a live form now. Its answers stay, and it can be published again.
 */
app.put('/api/drafts/:draftId/end', verifyToken, async (req, res) => {
  try {
    const now = new Date();
    const { data: updated, error } = await supabase
      .from('form_drafts')
      .update({ status: 'expired', expires_at: now.toISOString(), updated_at: now.toISOString() })
      .eq('draft_id', req.params.draftId)
      .eq('user_id', req.user.uid)
      .eq('status', 'active')
      .select('*')
      .maybeSingle();
    if (error) throw error;
    if (!updated) return res.status(404).json({ error: 'This form is not live.' });

    await TemplateData.findOneAndUpdate(
      { draftId: req.params.draftId },
      { status: 'expired', expiresAt: now, updatedAt: now, $setOnInsert: { ownerUid: req.user.uid, title: updated.title } },
      { upsert: true }
    ).catch(err => console.error('MongoDB sync error (end):', err));
    logAudit(req.user.uid, 'draft.ended', 'form_draft', req.params.draftId, { title: updated.title });
    res.json({ message: 'Form ended', draft: draftView(updated) });
  } catch (error) {
    console.error('Error ending form:', error);
    res.status(500).json({ error: 'The form could not be ended.' });
  }
});

/**
 * GET /api/drafts/scheduled
 * Fetch all scheduled form drafts for the current user
 */
app.get('/api/drafts/scheduled', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('user_id', req.user.uid)
      .eq('status', 'scheduled')
      .order('goes_live_at', { ascending: true });

    if (error) throw error;

    const drafts = (data || []).map(draftView);

    res.json({ drafts });
  } catch (error) {
    console.error('Error fetching scheduled drafts:', error);
    res.status(500).json({ error: 'Failed to fetch scheduled drafts' });
  }
});

/**
 * PUT /api/drafts/:draftId/schedule
 * Schedule a draft to go live at a future date/time
 */
app.put('/api/drafts/:draftId/schedule', verifyToken, async (req, res) => {
  try {
    const { goesLiveAt, expiresAt } = req.body;
    if (!goesLiveAt) return res.status(400).json({ error: 'goesLiveAt is required' });
    if (!expiresAt) return res.status(400).json({ error: 'expiresAt is required' });

    const liveDate = new Date(goesLiveAt);
    const expiryDate = new Date(expiresAt);

    if (isNaN(liveDate.getTime())) return res.status(400).json({ error: 'Invalid goesLiveAt' });
    if (isNaN(expiryDate.getTime())) return res.status(400).json({ error: 'Invalid expiresAt' });
    if (liveDate <= new Date()) return res.status(400).json({ error: 'goesLiveAt must be in the future' });
    if (expiryDate <= liveDate) return res.status(400).json({ error: 'expiresAt must be after goesLiveAt' });

    const { data: draft, error: findError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('draft_id', req.params.draftId)
      .eq('user_id', req.user.uid)
      .single();

    if (findError || !draft) return res.status(404).json({ error: 'Draft not found' });
    const unsupported = unsupportedRequiredField(draft.template_type, draft.config);
    if (unsupported) return res.status(400).json({ error: `${unsupported.label || unsupported.id} requires file upload, which is not available yet` });

    const { data: updated, error: updateError } = await supabase
      .from('form_drafts')
      .update({
        status: 'scheduled',
        goes_live_at: liveDate.toISOString(),
        expires_at: expiryDate.toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('draft_id', req.params.draftId)
      .select('*')
      .single();

    if (updateError) throw updateError;

    // If Agenda cannot persist the job, restore the previous row only when
    // this exact schedule is still present. Public fallback alone is not a
    // replacement for a timed activation job.
    try {
      await scheduleDraftActivation(req.params.draftId, liveDate);
    } catch (scheduleError) {
      console.error('Could not schedule draft activation:', scheduleError);
      const { error: rollbackError } = await supabase.from('form_drafts')
        .update({
          status: draft.status,
          goes_live_at: draft.goes_live_at || null,
          expires_at: draft.expires_at || null,
          updated_at: new Date().toISOString()
        })
        .eq('draft_id', req.params.draftId)
        .eq('user_id', req.user.uid)
        .eq('status', 'scheduled')
        .eq('goes_live_at', liveDate.toISOString());
      if (rollbackError) console.error('Could not roll back failed draft schedule:', rollbackError);
      if (draft.status === 'scheduled' && draft.goes_live_at) {
        await scheduleDraftActivation(req.params.draftId, new Date(draft.goes_live_at))
          .catch(restoreError => console.error('Could not restore prior draft activation job:', restoreError));
      }
      return res.status(503).json({ error: 'Could not schedule form activation; refresh the draft before trying again' });
    }

    // Sync scheduled status to MongoDB mirror (was previously Supabase-only)
    await TemplateData.findOneAndUpdate(
      { draftId: req.params.draftId },
      { status: 'scheduled', expiresAt: expiryDate, updatedAt: new Date(), $setOnInsert: { ownerUid: req.user.uid, title: updated.title } },
      { upsert: true }
    ).catch(err => console.error('MongoDB sync error (schedule):', err));

    res.json({
      message: 'Draft scheduled',
      draft: draftView(updated)
    });
  } catch (error) {
    console.error('Error scheduling draft:', error);
    res.status(500).json({ error: 'Failed to schedule draft: ' + error.message });
  }
});

/**
 * DELETE /api/drafts/:draftId/schedule
 * Cancel a scheduled draft activation
 */
app.delete('/api/drafts/:draftId/schedule', verifyToken, async (req, res) => {
  try {
    const { data: draft, error: findError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('draft_id', req.params.draftId)
      .eq('user_id', req.user.uid)
      .single();

    if (findError || !draft) return res.status(404).json({ error: 'Draft not found' });
    if (draft.status !== 'scheduled') return res.status(400).json({ error: 'Draft is not scheduled' });

    // Change the source-of-truth status first. A job already claimed by Agenda
    // can only activate rows that are still scheduled.
    const { data: updated, error: updateError } = await supabase
      .from('form_drafts')
      .update({
        status: 'draft',
        goes_live_at: null,
        expires_at: null,
        updated_at: new Date().toISOString()
      })
      .eq('draft_id', req.params.draftId)
      .eq('user_id', req.user.uid)
      .eq('status', 'scheduled')
      .select('*')
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updated) return res.status(409).json({ error: 'Draft status changed; refresh and try again' });

    // Job removal is cleanup; the status guard above prevents activation even
    // if Agenda has already loaded the job or cancellation fails.
    await cancelDraftActivation(req.params.draftId).catch(err =>
      console.error('Could not remove cancelled draft job:', err));

    // Sync cancelled status back to MongoDB mirror
    await TemplateData.findOneAndUpdate(
      { draftId: req.params.draftId },
      { status: 'draft', expiresAt: null, updatedAt: new Date(), $setOnInsert: { ownerUid: req.user.uid, title: updated.title } },
      { upsert: true }
    ).catch(err => console.error('MongoDB sync error (unschedule):', err));

    res.json({
      message: 'Schedule cancelled',
      draft: draftView(updated)
    });
  } catch (error) {
    console.error('Error cancelling draft schedule:', error);
    res.status(500).json({ error: 'Failed to cancel schedule' });
  }
});

/**
 * GET /api/forms/:draftId
 * Fetch public form config (no auth required)
 */
app.get('/api/forms/:draftId', async (req, res) => {
  // Browsers keep a 410 for good, so a form that is opened again would stay closed for them.
  res.set('Cache-Control', 'no-store');
  try {
    let { data: draft, error: findError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('draft_id', req.params.draftId)
      .single();
    
    if (findError || !draft) {
      return res.status(404).json({ error: 'Form not found', reason: 'missing' });
    }

    if (draft.status === 'draft' || !draft.expires_at) {
      return res.status(403).json({ error: 'This form link is not yet active.', reason: 'closed' });
    }

    // Scheduled but not yet time to go live
    if (draft.status === 'scheduled' && draft.goes_live_at && new Date() < new Date(draft.goes_live_at)) {
      return res.status(403).json({ error: 'This form is not open yet.', reason: 'early', opensAt: draft.goes_live_at });
    }

    // Fallback: scheduled and time has arrived but Agenda hasn't fired yet — auto-activate
    if (draft.status === 'scheduled' && draft.goes_live_at && new Date() >= new Date(draft.goes_live_at)) {
      const activated = await require('./utils/formActivation').activateScheduledForm(req.params.draftId, draft.goes_live_at);
      if (activated) draft = activated;
      else {
        const latest = await supabase.from('form_drafts').select('*').eq('draft_id', req.params.draftId).single();
        if (latest.error || !latest.data) return res.status(404).json({ error: 'Form not found', reason: 'missing' });
        draft = latest.data;
      }
    }

    if (new Date() > new Date(draft.expires_at) || draft.status === 'expired') {
      if (draft.status !== 'expired') {
        await supabase
          .from('form_drafts')
          .update({ status: 'expired', updated_at: new Date().toISOString() })
          .eq('draft_id', req.params.draftId);
      }
      return res.status(410).json({ error: 'This form link has expired.', reason: 'ended' });
    }

    if (draft.status !== 'active') return res.status(403).json({ error: 'This form link is not yet active.', reason: 'closed' });

    res.json({ title: draft.title, config: draft.config, templateType: draft.template_type });
  } catch (error) {
    console.error('Error fetching form:', error);
    res.status(500).json({ error: 'Failed to fetch form' });
  }
});

/**
 * POST /api/forms/:draftId/submit
 * Submit a public form (no auth required)
 */
app.post('/api/forms/:draftId/submit', submitLimiter, async (req, res) => {
  try {
    // Validate payload shape/size before touching the DB or mailer
    const { submittedData } = req.body || {};
    if (!submittedData || typeof submittedData !== 'object' || Array.isArray(submittedData)) {
      return res.status(400).json({ error: 'submittedData must be an object' });
    }
    const entries = Object.entries(submittedData);
    if (entries.length > 200) {
      return res.status(400).json({ error: 'Too many fields in submission' });
    }
    for (const [k, v] of entries) {
      if (typeof k !== 'string' || k.length > 200) {
        return res.status(400).json({ error: 'Invalid field name in submission' });
      }
      const s = typeof v === 'string' ? v : JSON.stringify(v);
      if (s && s.length > 20000) {
        return res.status(400).json({ error: 'Field value too large' });
      }
    }

    let { data: draft, error: findError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('draft_id', req.params.draftId)
      .single();
    
    if (findError || !draft) {
      return res.status(404).json({ error: 'Form not found', reason: 'missing' });
    }

    if (new Date() > new Date(draft.expires_at) || draft.status === 'expired') {
      return res.status(410).json({ error: 'This form link has expired.', reason: 'ended' });
    }

    if (draft.status === 'scheduled' && draft.goes_live_at && new Date() >= new Date(draft.goes_live_at)) {
      const activated = await require('./utils/formActivation').activateScheduledForm(req.params.draftId, draft.goes_live_at);
      if (activated) draft = activated;
      else {
        const latest = await supabase.from('form_drafts').select('*').eq('draft_id', req.params.draftId).single();
        if (latest.error || !latest.data) return res.status(404).json({ error: 'Form not found', reason: 'missing' });
        draft = latest.data;
      }
    }
    if (draft.status !== 'active') return res.status(403).json({ error: 'This form is not currently active', reason: 'closed' });
    const validationError = validateSubmission(draft.template_type, draft.config, submittedData);
    if (validationError) return res.status(400).json({ error: validationError });

    const submissionId = uuidv4();
    const identity = draft.template_type === 'student' ? candidateIdentity(submittedData, draft.config) : { name: null, email: null };
    const { error: submitError } = await supabase.rpc('record_form_submission', {
      p_submission_id: submissionId, p_draft_id: draft.draft_id, p_owner_id: draft.user_id,
      p_title: draft.title, p_data: submittedData, p_is_application: draft.template_type === 'student',
      p_name: identity.name, p_email: identity.email,
    });

    if (submitError) throw submitError;

    // Sync to MongoDB TemplateSubmission for analytics
    await TemplateSubmission.create({
      submissionId,
      draftId: draft.draft_id,
      ownerUid: draft.user_id,
      templateType: draft.template_type || 'unknown',
      title: draft.title,
      submittedData,
    }).catch(err => console.error('MongoDB sync error (TemplateSubmission):', err));

    const labelled = labelledAnswers(draft.template_type, draft.config, submittedData);
    // Fire and forget email (don't await so user gets fast response)
    const ownerAccount = await resolveEmailAccount(EmailAccount, draft.user_id, null).catch(() => null);
    if (ownerAccount) {
      buildTransporterFromAccount(ownerAccount)
        .then(transporter => transporter.sendMail({
          from: ownerAccount.email,
          to: ownerAccount.email,
          subject: `New Form Submission: ${draft.title}`,
          html: buildSubmissionEmailHtml(draft.title, labelled),
        }))
        .then(() => console.log('✅ Submission email sent!'))
        .catch(err => console.error('❌ Error sending submission email', err));
    } else {
      sendFormSubmissionEmail(draft.title, labelled);
    }

    res.json({ message: 'Form submitted successfully!' });
  } catch (error) {
    console.error('Error submitting form:', error);
    res.status(500).json({ error: 'Failed to submit form' });
  }
});

/**
 * GET /api/submissions
 * Fetch all form submissions for the logged-in user
 */
app.get('/api/submissions', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('form_submissions')
      .select('*')
      .eq('user_id', req.user.uid)
      .order('submitted_at', { ascending: false });

    if (error) throw error;

    const mapped = (data || []).map(s => ({
      submissionId: s.submission_id,
      candidateId: s.candidate_id || null,
      draftId: s.draft_id,
      title: s.title,
      submittedData: s.submitted_data,
      submittedAt: s.submitted_at
    }));

    res.json({ submissions: mapped });
  } catch (error) {
    console.error('Error fetching submissions:', error);
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

/**
 * GET /api/submissions/:draftId
 * Fetch all submissions for a specific draft
 */
app.get('/api/submissions/:draftId', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('form_submissions')
      .select('*')
      .eq('draft_id', req.params.draftId)
      .eq('user_id', req.user.uid)
      .order('submitted_at', { ascending: false });

    if (error) throw error;

    const mapped = (data || []).map(s => ({
      submissionId: s.submission_id,
      candidateId: s.candidate_id || null,
      draftId: s.draft_id,
      title: s.title,
      submittedData: s.submitted_data,
      submittedAt: s.submitted_at
    }));

    res.json({ submissions: mapped });
  } catch (error) {
    console.error('Error fetching submissions for draft:', error);
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

const CANDIDATE_STATUSES = new Set(['new', 'needs_contact_review', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn']);

app.get('/api/candidates', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase.from('candidates').select('id,name,email,status,created_at,updated_at')
      .eq('user_id', req.user.uid).order('updated_at', { ascending: false }).limit(500);
    if (error) throw error;
    res.json({ candidates: (data || []).map(c => ({ id: c.id, name: c.name, email: c.email,
      status: c.status, createdAt: c.created_at, updatedAt: c.updated_at })) });
  } catch (error) {
    console.error('Error fetching candidates:', error);
    res.status(500).json({ error: 'Failed to fetch candidates' });
  }
});

app.get('/api/candidates/:id', verifyToken, async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid candidate ID' });
    const { data: candidate, error } = await supabase.from('candidates').select('*')
      .eq('id', req.params.id).eq('user_id', req.user.uid).single();
    if (error || !candidate) return res.status(404).json({ error: 'Candidate not found' });
    const { data: applications, error: applicationsError } = await supabase.from('form_submissions').select('*')
      .eq('candidate_id', req.params.id).eq('user_id', req.user.uid).order('submitted_at', { ascending: false });
    if (applicationsError) throw applicationsError;
    const [interviews, notes] = await Promise.all([
      // Interviews booked before they were linked are found by the email.
      Interview.find({ ownerUid: req.user.uid, $or: [
        { candidateId: candidate.id },
        ...(candidate.email ? [{ candidateId: null, candidateEmail: candidate.email }] : []),
      ] }).collation({ locale: 'en', strength: 2 }).sort({ scheduledAt: -1 }).lean(),
      CandidateNote.find({ ownerUid: req.user.uid, candidateId: candidate.id }).sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ interviews, notes: notes.map(toNoteJson), candidate: { id: candidate.id, name: candidate.name, email: candidate.email,
      status: candidate.status, createdAt: candidate.created_at, updatedAt: candidate.updated_at },
      applications: (applications || []).map(s => ({ submissionId: s.submission_id, draftId: s.draft_id,
        title: s.title, submittedData: s.submitted_data, submittedAt: s.submitted_at })) });
  } catch (error) {
    console.error('Error fetching candidate detail:', error);
    res.status(500).json({ error: 'Failed to fetch candidate detail' });
  }
});

app.patch('/api/candidates/:id', verifyToken, async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'Invalid candidate ID' });
    const { status } = req.body || {};
    if (!CANDIDATE_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid candidate status' });
    const { data, error } = await supabase.from('candidates')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', req.params.id).eq('user_id', req.user.uid).select('*').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Candidate not found' });
    logAudit(req.user.uid, 'candidate.status_updated', 'candidate', req.params.id, { status });
    res.json({ candidate: { id: data.id, name: data.name, email: data.email, status: data.status,
      createdAt: data.created_at, updatedAt: data.updated_at } });
  } catch (error) {
    console.error('Error updating candidate:', error);
    res.status(500).json({ error: 'Failed to update candidate' });
  }
});

const ownsCandidate = async (ownerUid, id) => {
  if (!isUuid(id)) return null;
  const { data, error } = await supabase.from('candidates').select('id,status').eq('id', id).eq('user_id', ownerUid).maybeSingle();
  if (error) throw error;
  return data;
};
const toNoteJson = (note) => ({ id: String(note._id), text: note.text, createdAt: note.createdAt });

app.post('/api/candidates/:id/notes', verifyToken, async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 5000) return res.status(400).json({ error: 'Write a note of at most 5,000 characters.' });
    if (!await ownsCandidate(req.user.uid, req.params.id)) return res.status(404).json({ error: 'Candidate not found' });
    const note = await CandidateNote.create({ ownerUid: req.user.uid, candidateId: req.params.id, text });
    res.status(201).json({ note: toNoteJson(note) });
  } catch (error) {
    console.error('Error saving candidate note:', error);
    res.status(500).json({ error: 'Failed to save the note' });
  }
});

app.delete('/api/candidates/:id/notes/:noteId', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.noteId)) return res.status(400).json({ error: 'Invalid note id' });
    const { deletedCount } = await CandidateNote.deleteOne({ _id: req.params.noteId, ownerUid: req.user.uid, candidateId: req.params.id });
    if (!deletedCount) return res.status(404).json({ error: 'Note not found' });
    res.json({ deleted: true });
  } catch (error) {
    console.error('Error deleting candidate note:', error);
    res.status(500).json({ error: 'Failed to delete the note' });
  }
});

// ==========================================
// SPREADSHEET ENDPOINTS (MongoDB)
// ==========================================

const SPREADSHEET_LIMIT = 20;

/**
 * GET /api/spreadsheets
 * List all spreadsheets for the logged-in user
 */
app.get('/api/spreadsheets', verifyToken, async (req, res) => {
  try {
    const spreadsheets = await Spreadsheet.find({ ownerUid: req.user.uid })
      .select('-sheets')
      .sort({ updatedAt: -1 });
    res.json({ spreadsheets });
  } catch (error) {
    console.error('Error fetching spreadsheets:', error);
    res.status(500).json({ error: 'Failed to fetch spreadsheets' });
  }
});

/**
 * GET /api/spreadsheets/count
 * Get count of saved spreadsheets for the user
 * NOTE: Must be defined before /api/spreadsheets/:id to avoid route shadowing
 */
app.get('/api/spreadsheets/count', verifyToken, async (req, res) => {
  try {
    const count = await Spreadsheet.countDocuments({ ownerUid: req.user.uid });
    res.json({ count, limit: SPREADSHEET_LIMIT });
  } catch (error) {
    console.error('Error counting spreadsheets:', error);
    res.status(500).json({ error: 'Failed to count spreadsheets' });
  }
});

/**
 * GET /api/spreadsheets/metadata
 * List all spreadsheets with computed metadata (rows, columns, sheet count, size)
 * Does NOT return the full sheets data blob
 * NOTE: Must be defined before /api/spreadsheets/:id to avoid route shadowing
 */
app.get('/api/spreadsheets/metadata', verifyToken, async (req, res) => {
  try {
    const docs = await Spreadsheet.find({ ownerUid: req.user.uid })
      .select('name sheets createdAt updatedAt')
      .sort({ updatedAt: -1 });

    const metadata = docs.map((doc) => {
      const sheets = doc.sheets || [];
      // The part that holds something: the grid itself is always padded with
      // empty rows and columns. Looped, because Math.max(...cells) fails on a
      // large sheet and gives -Infinity for a blank one.
      let maxRows = 0;
      let maxCols = 0;
      const filled = (cell) => cell != null && cell !== '' && (typeof cell !== 'object'
        || (cell.v != null && cell.v !== '') || Boolean(cell.f) || Boolean(cell.ct?.s?.length));
      const count = (r, c, cell) => {
        if (!filled(cell)) return;
        if (r >= maxRows) maxRows = r + 1;
        if (c >= maxCols) maxCols = c + 1;
      };

      for (const sheet of sheets) {
        if (Array.isArray(sheet?.data)) {
          sheet.data.forEach((row, r) => Array.isArray(row) && row.forEach((cell, c) => count(r, c, cell)));
        } else if (Array.isArray(sheet?.celldata)) {
          sheet.celldata.forEach((cd) => cd && count(cd.r, cd.c, cd.v));
        }
      }

      const sizeBytes = Buffer.byteLength(JSON.stringify(sheets));

      return {
        _id: doc._id,
        name: doc.name,
        sheetCount: sheets.length,
        maxRows,
        maxCols,
        sizeBytes,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      };
    });

    res.json({ spreadsheets: metadata, count: metadata.length, limit: SPREADSHEET_LIMIT });
  } catch (error) {
    console.error('Error fetching spreadsheet metadata:', error);
    res.status(500).json({ error: 'Failed to fetch spreadsheet metadata' });
  }
});

/**
 * GET /api/spreadsheets/:id
 * Load a specific spreadsheet with full sheet data
 */
app.get('/api/spreadsheets/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid spreadsheet id format' });
    }
    const doc = await Spreadsheet.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!doc) {
      return res.status(404).json({ error: 'Spreadsheet not found' });
    }
    res.json({ spreadsheet: doc });
  } catch (error) {
    console.error('Error loading spreadsheet:', error);
    res.status(500).json({ error: 'Failed to load spreadsheet' });
  }
});

/**
 * POST /api/spreadsheets
 * Save a new spreadsheet (enforces 20-file limit)
 */
app.post('/api/spreadsheets', verifyToken, async (req, res) => {
  try {
    const { sheets, replace } = req.body;
    const name = typeof req.body.name === 'string' ? req.body.name.trim().slice(0, 120) : '';

    if (!name) {
      return res.status(400).json({ error: 'Spreadsheet name is required' });
    }

    const existing = await Spreadsheet.findOne({ ownerUid: req.user.uid, name });
    if (existing) {
      if (replace !== true) return res.status(409).json({ error: `You already have a file named "${name}". Choose another name.` });
      existing.sheets = sheets;
      existing.updatedAt = new Date();
      await existing.save();
      return res.json({ message: 'Spreadsheet updated', spreadsheet: existing });
    }

    const count = await Spreadsheet.countDocuments({ ownerUid: req.user.uid });
    if (count >= SPREADSHEET_LIMIT) {
      return res.status(409).json({
        error: `You can keep ${SPREADSHEET_LIMIT} files. Delete one in Files to save another.`,
        limit: SPREADSHEET_LIMIT,
      });
    }

    const newDoc = await Spreadsheet.create({
      ownerUid: req.user.uid,
      name,
      sheets,
    });

    res.json({ message: 'Spreadsheet saved', spreadsheet: newDoc });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'You already have a file with this name. Choose another name.' });
    console.error('Error saving spreadsheet:', error);
    res.status(500).json({ error: 'Failed to save spreadsheet' });
  }
});

/**
 * PUT /api/spreadsheets/:id
 * Update an existing spreadsheet
 */
app.put('/api/spreadsheets/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid spreadsheet id format' });
    }
    const { name, sheets } = req.body;

    const doc = await Spreadsheet.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!doc) {
      return res.status(404).json({ error: 'Spreadsheet not found' });
    }

    if (name) doc.name = name;
    if (sheets) doc.sheets = sheets;
    doc.updatedAt = new Date();
    await doc.save();

    res.json({ message: 'Spreadsheet updated', spreadsheet: doc });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'You already have a file with this name. Choose another name.' });
    console.error('Error updating spreadsheet:', error);
    res.status(500).json({ error: 'Failed to update spreadsheet' });
  }
});

/**
 * DELETE /api/spreadsheets/:id
 * Delete a spreadsheet from MongoDB
 */
app.delete('/api/spreadsheets/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid spreadsheet id format' });
    }
    const result = await Spreadsheet.deleteOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Spreadsheet not found or unauthorized' });
    }
    res.json({ message: 'Spreadsheet deleted successfully' });
  } catch (error) {
    console.error('Error deleting spreadsheet:', error);
    res.status(500).json({ error: 'Failed to delete spreadsheet' });
  }
});

/**
 * GET /api/spreadsheets/:id/headers
 * Extract first-row column headers from a saved spreadsheet
 * Used by Email Body Editor to import variables from Roster Studio files
 */
app.get('/api/spreadsheets/:id/headers', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid spreadsheet id format' });
    }
    const doc = await Spreadsheet.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!doc) {
      return res.status(404).json({ error: 'Spreadsheet not found' });
    }

    const sheets = doc.sheets || [];
    if (sheets.length === 0) {
      return res.json({ headers: [] });
    }

    const firstSheet = sheets[0];
    const headers = [];

    // Try dense data matrix first: sheet.data[row][col]
    if (firstSheet.data && Array.isArray(firstSheet.data)) {
      const firstRow = firstSheet.data[0];
      if (firstRow) {
        for (const cell of firstRow) {
          if (cell) {
            const val = cell.m ?? cell.v ?? '';
            if (String(val).trim()) headers.push(String(val).trim());
          }
        }
      }
    }

    // Fallback to sparse celldata: find all cells with r === 0
    if (headers.length === 0 && firstSheet.celldata && Array.isArray(firstSheet.celldata)) {
      const firstRowCells = firstSheet.celldata
        .filter((cd) => cd.r === 0)
        .sort((a, b) => a.c - b.c);
      for (const cd of firstRowCells) {
        const val = cd.v?.m ?? cd.v?.v ?? '';
        if (String(val).trim()) headers.push(String(val).trim());
      }
    }

    res.json({ headers });
  } catch (error) {
    console.error('Error fetching spreadsheet headers:', error);
    res.status(500).json({ error: 'Failed to fetch spreadsheet headers' });
  }
});

// ==========================================
// MEETINGS ENDPOINTS (Supabase)
// ==========================================

app.get('/api/meetings', verifyToken, async (req, res) => {
  try {
    // Supabase returns at most 1,000 rows per request.
    const data = [];
    for (let page; !page || page.length === 1000;) {
      const { data: rows, error } = await supabase
        .from('meetings')
        .select('*')
        .eq('user_id', req.user.uid)
        .order('created_at', { ascending: false })
        .order('id')
        .range(data.length, data.length + 999);
      if (error) throw error;
      page = rows || [];
      data.push(...page);
    }
    // Attach computed time so the dashboard shows the same numbers the
    // time-budget overview and alerts use. LedgerAI tracks time, not money.
    const splits = await splitsByMeeting(req.user.uid);
    const meetings = data.map((m) => ({
      ...m,
      split: splits.get(String(m.id)) || null,
      hours: meetingHours(m),
      personHours: computePersonHours(m),
    }));
    res.json({ meetings });
  } catch (error) {
    console.error('Error fetching meetings:', error);
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
});

const { classifyMeeting } = require('./utils/aiClassifier');
const { checkBudgetAlerts } = require('./utils/budgetAlerts');
const { meetingHours, computePersonHours, currentBudgetMonth } = require('./utils/meetingCost');
const { splitsByMeeting, hoursByProject, UNATTRIBUTED } = require('./utils/meetingSplits');

// The AI only ever picks from the user's own projects (never sample ones).
const getUserProjectsForAI = (ownerUid) => Project.find({ ownerUid, status: { $ne: 'Archived' } })
  .select('name code description')
  .lean()
  .catch(() => []);

app.post('/api/meetings', verifyToken, async (req, res) => {
  try {
    const { title, description, startTime, endTime, durationMinutes, attendees, aiProject, aiConfidence, requiresHumanReview, confidenceThreshold } = req.body;
    let resolvedProject = aiProject;
    let resolvedConfidence = aiConfidence;
    let resolvedReview = requiresHumanReview;
    const threshold = Number(confidenceThreshold) || 70;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'title is required' });
    }

    if (!resolvedProject || resolvedProject === 'Unattributed') {
      const classified = await classifyMeeting({
        title,
        description,
        durationMinutes: Number(durationMinutes) || 60,
        attendeesCount: Array.isArray(attendees) ? attendees.length : 1,
        apiKey: req.headers['x-gemini-api-key'],
        projects: await getUserProjectsForAI(req.user.uid),
      });
      resolvedProject = classified.project_name;
      resolvedConfidence = classified.confidence_score;
      if (resolvedReview === undefined) {
        resolvedReview = classified.confidence_score < threshold;
      }
    }

    const { data, error } = await supabase
      .from('meetings')
      .insert({
        user_id: req.user.uid,
        title,
        start_time: startTime,
        end_time: endTime,
        duration_minutes: durationMinutes,
        attendees: attendees || [],
        ai_project: resolvedProject,
        ai_confidence: resolvedConfidence,
        requires_human_review: resolvedReview || false,
      })
      .select('*')
      .single();
    if (error) throw error;
    // Before the answer, so a page that reloads its alerts now sees a new one.
    if (resolvedProject && resolvedProject !== 'Unattributed') await checkBudgetAlerts(req.user.uid, resolvedProject, req.user.email);
    res.json({ meeting: data });
  } catch (error) {
    console.error('Error saving meeting:', error);
    res.status(500).json({ error: 'Failed to save meeting' });
  }
});

app.post('/api/meetings/classify', verifyToken, async (req, res) => {
  try {
    const { meetingId, title, description, durationMinutes, attendeesCount, confidenceThreshold } = req.body;
    if (!title && !meetingId) {
      return res.status(400).json({ error: 'title or meetingId is required' });
    }
    const threshold = Number(confidenceThreshold) || 70;
    const result = await classifyMeeting({
      title: title || '',
      description: description || '',
      durationMinutes: Number(durationMinutes) || 60,
      attendeesCount: Number(attendeesCount) || 1,
      apiKey: req.headers['x-gemini-api-key'],
      projects: await getUserProjectsForAI(req.user.uid),
    });
    const requiresHumanReview = result.confidence_score < threshold;

    if (meetingId) {
      await supabase
        .from('meetings')
        .update({
          ai_project: result.project_name,
          ai_confidence: result.confidence_score,
          requires_human_review: requiresHumanReview,
        })
        .eq('id', meetingId)
        .eq('user_id', req.user.uid);
    }

    res.json({ ...result, requires_human_review: requiresHumanReview });
  } catch (error) {
    console.error('Error classifying meeting:', error);
    res.status(500).json({ error: 'Failed to classify meeting' });
  }
});

app.delete('/api/meetings/:id', verifyToken, async (req, res) => {
  try {
    const { data: removed, error } = await supabase
      .from('meetings')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.uid)
      .select('*');
    if (error) throw error;
    // Remembered, or the next calendar sync would add the meeting again.
    const eventId = removed?.[0]?.calendar_event_id;
    if (eventId) await RemovedCalendarEvent.updateOne({ ownerUid: req.user.uid, eventId }, {}, { upsert: true });
    // Delete orphaned cost splits or budget/attribution reads join ghost rows
    await MeetingSplit.deleteMany({ ownerUid: req.user.uid, meetingId: req.params.id })
      .catch(err => console.error('MongoDB sync error (delete splits):', err));
    res.json({ message: 'Meeting deleted' });
    logAudit(req.user.uid, 'meeting.deleted', 'meeting', req.params.id, null);
  } catch (error) {
    console.error('Error deleting meeting:', error);
    res.status(500).json({ error: 'Failed to delete meeting' });
  }
});

// LedgerAI is free and open source and does not track money: the hourly-rate
// endpoints (/api/rates) and the cost preview (/api/meetings/cost) were removed.
// Meeting time is measured in person-hours instead (see utils/meetingCost.js).
// The MeetingRate model stays only so older rows are still covered by data
// export and account deletion.

// AI attribution override ledger: human corrects AI tag. Old+new kept in audit.
// One project replaces a split. `requiresHumanReview: true` puts a meeting back
// in the queue, which is how a decision is undone.
app.put('/api/meetings/:id/attribution', verifyToken, async (req, res) => {
  try {
    const { aiProject, overrideReason, requiresHumanReview } = req.body || {};
    const toReview = requiresHumanReview === true;
    if (!aiProject) return res.status(400).json({ error: 'aiProject is required' });
    const { data: existing, error: fetchError } = await supabase
      .from('meetings')
      .select('id,ai_project,ai_confidence')
      .eq('id', req.params.id)
      .eq('user_id', req.user.uid)
      .single();
    if (fetchError) return res.status(404).json({ error: 'Meeting not found' });
    const { data, error } = await supabase
      .from('meetings')
      .update({ ai_project: aiProject, requires_human_review: toReview })
      .eq('id', req.params.id)
      .eq('user_id', req.user.uid)
      .select('*')
      .single();
    if (error) throw error;
    await MeetingSplit.deleteOne({ ownerUid: req.user.uid, meetingId: req.params.id });
    if (!toReview && aiProject !== UNATTRIBUTED) await checkBudgetAlerts(req.user.uid, aiProject, req.user.email);
    logAudit(req.user.uid, 'meeting.attribution_overridden', 'meeting', req.params.id, {
      oldProject: existing?.ai_project || null,
      newProject: aiProject,
      overrideReason: overrideReason || null,
    });
    res.json({ meeting: data });
  } catch (error) {
    console.error('Error overriding attribution:', error);
    res.status(500).json({ error: 'Failed to override attribution' });
  }
});

// --- Meeting Cost Splits (attribution queue: split one meeting %) ---

app.get('/api/meetings/splits', verifyToken, async (req, res) => {
  try {
    const splits = await MeetingSplit.find({ ownerUid: req.user.uid }).sort({ updatedAt: -1 }).lean();
    res.json({ splits });
  } catch (error) {
    console.error('Error fetching splits:', error);
    res.status(500).json({ error: 'Failed to fetch splits' });
  }
});

app.post('/api/meetings/:id/split', verifyToken, async (req, res) => {
  try {
    const { parts } = req.body || {};
    if (!Array.isArray(parts) || parts.length < 2) {
      return res.status(400).json({ error: 'parts array with at least 2 entries is required' });
    }
    for (const p of parts) {
      if (!p.aiProject || typeof p.pct !== 'number' || p.pct <= 0 || p.pct > 100) {
        return res.status(400).json({ error: 'Each part needs aiProject and pct (0-100]' });
      }
    }
    if (new Set(parts.map((p) => p.aiProject)).size !== parts.length) {
      return res.status(400).json({ error: 'Each part needs a different project' });
    }
    const total = parts.reduce((a, p) => a + p.pct, 0);
    if (Math.abs(total - 100) > 0.01) {
      return res.status(400).json({ error: `Percentages must sum to 100 (got ${total})` });
    }
    const { data: meeting, error: fetchError } = await supabase
      .from('meetings')
      .select('id,ai_project')
      .eq('id', req.params.id)
      .eq('user_id', req.user.uid)
      .single();
    if (fetchError) return res.status(404).json({ error: 'Meeting not found' });

    const split = await MeetingSplit.findOneAndUpdate(
      { ownerUid: req.user.uid, meetingId: req.params.id },
      { parts, updatedAt: new Date() },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    // Primary (largest) part becomes the meeting tag; review cleared
    const primary = [...parts].sort((a, b) => b.pct - a.pct)[0];
    const { error } = await supabase
      .from('meetings')
      .update({ ai_project: primary.aiProject, requires_human_review: false })
      .eq('id', req.params.id)
      .eq('user_id', req.user.uid);
    if (error) throw error;
    for (const { aiProject } of parts) await checkBudgetAlerts(req.user.uid, aiProject, req.user.email);
    logAudit(req.user.uid, 'meeting.split', 'meeting', req.params.id, { from: meeting?.ai_project || null, parts });
    res.status(201).json({ split });
  } catch (error) {
    console.error('Error splitting meeting:', error);
    res.status(500).json({ error: 'Failed to split meeting' });
  }
});

// --- Project time budgets (monthly hour budgets + hours used) ---
// A budget is a monthly limit on meeting time, in person-hours. It is stored
// in ProjectBudget.monthlyCap (hours) and exposed as `monthlyHours`.
const toBudgetJson = (b) => ({ ...b, monthlyHours: b.monthlyCap });

app.get('/api/budgets', verifyToken, async (req, res) => {
  try {
    const budgets = await ProjectBudget.find({ ownerUid: req.user.uid }).sort({ project: 1 }).lean();
    res.json({ budgets: budgets.map(toBudgetJson) });
  } catch (error) {
    console.error('Error fetching budgets:', error);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
});

app.post('/api/budgets', verifyToken, async (req, res) => {
  try {
    const { project } = req.body || {};
    // `monthlyCap` is still accepted for older clients; both mean hours.
    const hoursInput = req.body?.monthlyHours ?? req.body?.monthlyCap;
    if (!project || typeof project !== 'string') return res.status(400).json({ error: 'project is required' });
    if (hoursInput === undefined || hoursInput === '' || !Number.isFinite(Number(hoursInput)) || Number(hoursInput) < 0) {
      return res.status(400).json({ error: 'monthlyHours (>=0) is required' });
    }
    const doc = await ProjectBudget.findOneAndUpdate(
      { ownerUid: req.user.uid, project: project.trim() },
      { monthlyCap: Number(hoursInput), updatedAt: new Date() },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    logAudit(req.user.uid, 'budget.upserted', 'project_budget', doc._id, { project: doc.project, monthlyHours: doc.monthlyCap });
    res.status(201).json({ budget: toBudgetJson(doc.toObject()) });
  } catch (error) {
    console.error('Error saving budget:', error);
    res.status(500).json({ error: 'Failed to save budget' });
  }
});

app.delete('/api/budgets/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid budget id format' });
    const r = await ProjectBudget.findOneAndDelete({ _id: req.params.id, ownerUid: req.user.uid });
    if (!r) return res.status(404).json({ error: 'Budget not found' });
    logAudit(req.user.uid, 'budget.deleted', 'project_budget', req.params.id, null);
    res.json({ message: 'Budget deleted' });
  } catch (error) {
    console.error('Error deleting budget:', error);
    res.status(500).json({ error: 'Failed to delete budget' });
  }
});

// Meeting time per project for the current month + how much of each budget is used
app.get('/api/budgets/overview', verifyToken, async (req, res) => {
  try {
    const { monthStart, monthEnd, monthTag } = currentBudgetMonth();
    const { data: meetings, error } = await supabase
      .from('meetings')
      .select('id,duration_minutes,attendees,ai_project,start_time')
      .eq('user_id', req.user.uid)
      .gte('start_time', monthStart)
      .lt('start_time', monthEnd)
      .limit(2000);
    if (error) throw error;
    const used = hoursByProject(meetings, await splitsByMeeting(req.user.uid));
    const budgets = await ProjectBudget.find({ ownerUid: req.user.uid }).lean();
    const rows = budgets.map(b => ({
      project: b.project,
      monthlyHours: b.monthlyCap,
      usedHours: used[b.project] || 0,
      // Floor, so 100% ("Over budget") means the budget is really used up
      pct: b.monthlyCap > 0 ? Math.floor(((used[b.project] || 0) / b.monthlyCap) * 100) : 0,
    }));
    const withoutBudget = Object.entries(used)
      .filter(([p]) => !budgets.some(b => b.project === p))
      .map(([project, usedHours]) => ({ project, monthlyHours: 0, usedHours, pct: 0 }));
    res.json({ month: monthTag, unit: 'person-hours', rows: [...rows, ...withoutBudget] });
  } catch (error) {
    console.error('Error building budget overview:', error);
    res.status(500).json({ error: 'Failed to build budget overview' });
  }
});

// ==========================================
// ALERTS ENDPOINTS (Supabase)
// ==========================================

app.get('/api/alerts', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('alerts')
      .select('*')
      .eq('user_id', req.user.uid)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ alerts: data || [] });
  } catch (error) {
    console.error('Error fetching alerts:', error);
    res.status(500).json({ error: 'Failed to fetch alerts' });
  }
});

app.post('/api/alerts', verifyToken, async (req, res) => {
  try {
    const { type, title, description } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'title is required' });
    }
    const { data, error } = await supabase
      .from('alerts')
      .insert({
        user_id: req.user.uid,
        type: type || 'info',
        title,
        description,
        resolved: false,
      })
      .select('*')
      .single();
    if (error) throw error;
    res.json({ alert: data });
  } catch (error) {
    console.error('Error saving alert:', error);
    res.status(500).json({ error: 'Failed to save alert' });
  }
});

app.put('/api/alerts/:id/resolve', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('alerts')
      .update({ resolved: req.body?.resolved !== false }) // false opens it again
      .eq('id', req.params.id)
      .eq('user_id', req.user.uid)
      .select('*')
      .single();
    if (error) throw error;
    res.json({ alert: data });
  } catch (error) {
    console.error('Error resolving alert:', error);
    res.status(500).json({ error: 'Failed to resolve alert' });
  }
});

app.delete('/api/alerts/:id', verifyToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from('alerts')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.uid);
    if (error) throw error;
    res.json({ message: 'Alert deleted' });
  } catch (error) {
    console.error('Error deleting alert:', error);
    res.status(500).json({ error: 'Failed to delete alert' });
  }
});

// ==========================================
// EMAIL AUTOMATION ENDPOINTS
// ==========================================

// --- Email Drafts CRUD ---

// Defense-in-depth HTML sanitizer for stored draft bodies (the client also
// sanitizes at render time with DOMPurify). Strips scripts, event-handler
// attributes, and javascript: URLs while keeping email-safe formatting tags.
function sanitizeBodyHtml(html) {
  if (typeof html !== 'string') return html;
  return html
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi, '$1="#"')
    .slice(0, 500000);
}

/** The composer's choices, when they are of the right kind. */
function draftChoices({ accountId, mapping }) {
  const choices = {};
  if (accountId === null || (typeof accountId === 'string' && /^[a-f\d]{24}$/i.test(accountId))) choices.accountId = accountId;
  if (mapping && typeof mapping === 'object' && !Array.isArray(mapping)) {
    choices.mapping = Object.fromEntries(Object.entries(mapping).slice(0, 100)
      .filter(([key, value]) => /^[a-z0-9_]+$/.test(key) && typeof value === 'string'));
  }
  return choices;
}

app.post('/api/email/drafts', verifyToken, async (req, res) => {
  try {
    const { subject, bodyHtml, variables, dataSourceType, dataSourceFile, dataSourceSheetId } = req.body;

    if (bodyHtml === undefined) {
      return res.status(400).json({ error: 'bodyHtml is required' });
    }

    const draft = await EmailDraft.create({
      ownerUid: req.user.uid,
      subject: canonicalizeTemplate(subject || ''),
      bodyHtml: canonicalizeTemplate(sanitizeBodyHtml(bodyHtml)),
      variables: variables || [],
      dataSourceType: dataSourceType || 'none',
      dataSourceFile: dataSourceFile || null,
      dataSourceSheetId: dataSourceSheetId || null,
      ...draftChoices(req.body),
    });

    res.json({ message: 'Draft saved', draft });
  } catch (error) {
    console.error('Error saving email draft:', error);
    res.status(500).json({ error: 'Failed to save draft' });
  }
});

app.get('/api/email/drafts', verifyToken, async (req, res) => {
  try {
    const drafts = await EmailDraft.aggregate([
      { $match: { ownerUid: req.user.uid } },
      { $sort: { updatedAt: -1 } },
      { $limit: 100 },
      { $project: {
        ownerUid: 1, subject: 1, variables: 1, dataSourceType: 1,
        dataSourceFile: 1, dataSourceSheetId: 1, createdAt: 1, updatedAt: 1,
        bodyPreview: { $substrCP: [{ $ifNull: ['$bodyHtml', ''] }, 0, 2000] },
      } },
    ]);
    const used = await EmailCampaign.aggregate([
      { $match: { ownerUid: req.user.uid, draftId: { $in: drafts.map((d) => d._id) }, status: { $nin: ['cancelled', 'draft', 'scheduled'] } } },
      { $group: { _id: '$draftId', lastSentAt: { $max: { $ifNull: ['$startedAt', '$createdAt'] } } } },
    ]);
    const last = new Map(used.map((u) => [String(u._id), u.lastSentAt]));
    res.json({ drafts: drafts.map((d) => ({ ...d, lastSentAt: last.get(String(d._id)) || null })) });
  } catch (error) {
    console.error('Error fetching email drafts:', error);
    res.status(500).json({ error: 'Failed to fetch drafts' });
  }
});

app.get('/api/email/drafts/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid draft id format' });
    }
    const draft = await EmailDraft.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!draft) {
      return res.status(404).json({ error: 'Draft not found' });
    }
    res.json({ draft });
  } catch (error) {
    console.error('Error fetching email draft:', error);
    res.status(500).json({ error: 'Failed to fetch draft' });
  }
});

app.put('/api/email/drafts/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid draft id format' });
    }
    const { subject, bodyHtml, variables, dataSourceType, dataSourceFile, dataSourceSheetId } = req.body;
    const draft = await EmailDraft.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!draft) {
      return res.status(404).json({ error: 'Draft not found' });
    }

    if (subject !== undefined) draft.subject = canonicalizeTemplate(subject);
    if (bodyHtml !== undefined) draft.bodyHtml = canonicalizeTemplate(sanitizeBodyHtml(bodyHtml));
    if (variables !== undefined) draft.variables = variables;
    if (dataSourceType !== undefined) draft.dataSourceType = dataSourceType;
    if (dataSourceFile !== undefined) draft.dataSourceFile = dataSourceFile;
    if (dataSourceSheetId !== undefined) draft.dataSourceSheetId = dataSourceSheetId;
    Object.assign(draft, draftChoices(req.body));
    draft.updatedAt = new Date();
    await draft.save();

    res.json({ message: 'Draft updated', draft });
  } catch (error) {
    console.error('Error updating email draft:', error);
    res.status(500).json({ error: 'Failed to update draft' });
  }
});

app.delete('/api/email/drafts/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid draft id format' });
    }
    const result = await EmailDraft.deleteOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Draft not found or unauthorized' });
    }
    res.json({ message: 'Draft deleted' });
  } catch (error) {
    console.error('Error deleting email draft:', error);
    res.status(500).json({ error: 'Failed to delete draft' });
  }
});

// --- Email Accounts (Multi-Account, Encrypted) ---

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

async function migrateLegacyEmailConfig(userId) {
  const existing = await EmailAccount.findOne({ ownerUid: userId });
  if (existing) return;
  const legacy = await EmailConfig.findOne({ ownerUid: userId });
  if (!legacy) return;
  await EmailAccount.create({
    ownerUid: userId,
    email: legacy.email,
    label: 'Migrated',
    authMethod: legacy.authMethod,
    smtpHost: legacy.smtpHost,
    smtpPort: legacy.smtpPort,
    appPassword: legacy.appPassword ? encrypt(legacy.appPassword) : null,
    refreshToken: legacy.refreshToken ? encrypt(legacy.refreshToken) : null,
    clientId: legacy.clientId || null,
    clientSecret: legacy.clientSecret ? encrypt(legacy.clientSecret) : null,
    isDefault: true,
    isActive: legacy.isActive,
  });
}

function formatAccountResponse(account) {
  return {
    id: account._id,
    email: account.email,
    label: account.label || '',
    authMethod: account.authMethod,
    smtpHost: account.smtpHost,
    smtpPort: account.smtpPort,
    clientId: account.clientId || '',
    isDefault: account.isDefault,
    isActive: account.isActive,
    canSend: canSend(account),
    hasAppPassword: !!account.appPassword,
    hasRefreshToken: !!account.refreshToken,
    hasClientSecret: !!account.clientSecret,
  };
}

app.get('/api/email/accounts', verifyToken, async (req, res) => {
  try {
    await migrateLegacyEmailConfig(req.user.uid);
    const accounts = await EmailAccount.find({ ownerUid: req.user.uid }).sort({ isDefault: -1, createdAt: 1 });
    res.json({ accounts: accounts.map(formatAccountResponse), appPasswords: canSend({ authMethod: 'app_password' }) });
  } catch (error) {
    console.error('Error fetching email accounts:', error);
    res.status(500).json({ error: 'Failed to fetch email accounts' });
  }
});

app.post('/api/email/accounts', verifyToken, async (req, res) => {
  try {
    const { email, label, authMethod, smtpHost, smtpPort, appPassword, refreshToken, clientId, clientSecret } = req.body;

    if (!email || !authMethod) {
      return res.status(400).json({ error: 'email and authMethod are required' });
    }

    const existing = await EmailAccount.findOne({ ownerUid: req.user.uid, email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const count = await EmailAccount.countDocuments({ ownerUid: req.user.uid });

    const accountData = {
      ownerUid: req.user.uid,
      email,
      label: label || '',
      authMethod,
      smtpHost: smtpHost || 'smtp.gmail.com',
      smtpPort: smtpPort || 587,
      isDefault: count === 0,
    };

    if (!canSend({ authMethod })) return res.status(400).json({ error: APP_PASSWORD_REFUSED });
    if (authMethod === 'app_password') {
      validateSmtpSettings(accountData.smtpHost, accountData.smtpPort);
      if (!appPassword) return res.status(400).json({ error: 'appPassword is required for app_password auth' });
      accountData.appPassword = encrypt(appPassword);
    } else if (authMethod === 'oauth2') {
      if (!refreshToken || !clientId || !clientSecret) {
        return res.status(400).json({ error: 'refreshToken, clientId, and clientSecret are required for oauth2 auth' });
      }
      accountData.refreshToken = encrypt(refreshToken);
      accountData.clientId = clientId;
      accountData.clientSecret = encrypt(clientSecret);
    }

    const account = await EmailAccount.create(accountData);
    res.status(201).json({ account: formatAccountResponse(account) });
  } catch (error) {
    console.error('Error creating email account:', error);
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Failed to create email account' });
  }
});

app.put('/api/email/accounts/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid account id format' });
    }
    const { label, smtpHost, smtpPort, appPassword, refreshToken, clientId, clientSecret } = req.body;

    const account = await EmailAccount.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!account) {
      return res.status(404).json({ error: 'Email account not found' });
    }

    if (label !== undefined) account.label = label;
    if (smtpHost) account.smtpHost = smtpHost;
    if (smtpPort) account.smtpPort = smtpPort;
    if (account.authMethod === 'app_password') validateSmtpSettings(account.smtpHost, account.smtpPort);
    if (appPassword) account.appPassword = encrypt(appPassword);
    if (refreshToken) account.refreshToken = encrypt(refreshToken);
    if (clientId) account.clientId = clientId;
    if (clientSecret) account.clientSecret = encrypt(clientSecret);
    account.updatedAt = new Date();

    await account.save();
    res.json({ account: formatAccountResponse(account) });
  } catch (error) {
    console.error('Error updating email account:', error);
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Failed to update email account' });
  }
});

app.delete('/api/email/accounts/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid account id format' });
    }
    const account = await EmailAccount.findOneAndDelete({ _id: req.params.id, ownerUid: req.user.uid });
    if (!account) {
      return res.status(404).json({ error: 'Email account not found' });
    }

    if (account.isDefault) {
      const next = await EmailAccount.findOne({ ownerUid: req.user.uid }).sort({ createdAt: 1 });
      if (next) {
        next.isDefault = true;
        await next.save();
      }
    }

    res.json({ message: 'Email account deleted' });
  } catch (error) {
    console.error('Error deleting email account:', error);
    res.status(500).json({ error: 'Failed to delete email account' });
  }
});

app.put('/api/email/accounts/:id/default', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid account id format' });
    }
    await EmailAccount.updateMany({ ownerUid: req.user.uid }, { isDefault: false });
    const account = await EmailAccount.findOneAndUpdate(
      { _id: req.params.id, ownerUid: req.user.uid },
      { isDefault: true, updatedAt: new Date() },
      { new: true }
    );
    if (!account) {
      return res.status(404).json({ error: 'Email account not found' });
    }
    res.json({ account: formatAccountResponse(account) });
  } catch (error) {
    console.error('Error setting default email account:', error);
    res.status(500).json({ error: 'Failed to set default account' });
  }
});

app.post('/api/email/accounts/:id/test', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid account id format' });
    }
    const account = await EmailAccount.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!account) {
      return res.status(404).json({ error: 'Email account not found' });
    }

    const transporter = await buildTransporterFromAccount(account);
    await transporter.sendMail({
      from: account.email,
      to: account.email,
      subject: 'LedgerAI — Test Email',
      html: '<p>This is a test email from LedgerAI. Your email account configuration is working correctly!</p>',
    });

    res.json({ message: 'Test email sent successfully' });
  } catch (error) {
    console.error('Error sending test email:', error);
    res.status(500).json({ error: 'Failed to send test email: ' + error.message });
  }
});

// --- Email Test Send (legacy, uses default account) ---

app.post('/api/email/test', verifyToken, async (req, res) => {
  try {
    await migrateLegacyEmailConfig(req.user.uid);
    if (req.body?.draftId) {
      const to = await require('./utils/emailCampaignFlow').sendTest(req.user.uid, req.body);
      return res.json({ message: 'Test email sent successfully', to });
    }
    const { accountId } = req.body || {};
    const account = await resolveEmailAccount(EmailAccount, req.user.uid, accountId);
    if (!account) {
      return res.status(400).json({ error: 'No email account configured. Please add an email account first.' });
    }

    const transporter = await buildTransporterFromAccount(account);
    await transporter.sendMail({
      from: account.email,
      to: account.email,
      subject: 'LedgerAI — Test Email',
      html: '<p>This is a test email from LedgerAI Email Automation. Your email configuration is working correctly!</p>',
    });

    res.json({ message: 'Test email sent successfully' });
  } catch (error) {
    console.error('Error sending test email:', error);
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Failed to send test email: ' + error.message });
  }
});

// --- Email Send (Campaign) ---

// What sending would do. Its `review` value has to come back with the send
// request, so nothing can be sent that was not looked at first.
app.post('/api/email/preview', verifyToken, async (req, res) => {
  try {
    await migrateLegacyEmailConfig(req.user.uid);
    res.json(await require('./utils/emailCampaignFlow').previewCampaign(req.user.uid, req.body));
  } catch (err) {
    if (!err.status) console.error('Error previewing emails:', err);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'The emails could not be prepared. Try again.' });
  }
});

app.post('/api/email/send', verifyToken, async (req, res) => {
  try {
    await migrateLegacyEmailConfig(req.user.uid);
    const { campaign, existing } = await require('./utils/emailCampaignFlow').createCampaign(req.user.uid, req.body, false);
    res.status(202).json({ message: existing ? 'Campaign already queued' : 'Campaign queued', campaignId: campaign._id, status: campaign.status, totalRecipients: campaign.recipients.length });
  } catch (err) {
    if (!err.status) console.error('Error queueing email campaign:', err);
    res.status(err.status || 500).json({ error: err.message });
  }
});

// --- Suppression List (unsubscribe / bounce) ---

app.get('/api/email/suppressions', verifyToken, async (req, res) => {
  try {
    const list = await EmailSuppression.find({ ownerUid: req.user.uid }).sort({ createdAt: -1 }).limit(5000).select('email reason createdAt').lean();
    res.json({ suppressions: list });
  } catch (error) {
    console.error('Error fetching suppressions:', error);
    res.status(500).json({ error: 'Failed to fetch suppressions' });
  }
});

app.post('/api/email/suppressions', verifyToken, async (req, res) => {
  try {
    const { email, reason } = req.body || {};
    if (reason && !['unsubscribed', 'bounced', 'complained', 'manual'].includes(reason)) return res.status(400).json({ error: 'Invalid reason' });
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' });
    const doc = await EmailSuppression.findOneAndUpdate(
      { ownerUid: req.user.uid, email: String(email).toLowerCase().trim() },
      // Someone who unsubscribed stays unsubscribed.
      { $setOnInsert: { reason: reason || 'manual' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.status(201).json({ suppression: doc });
  } catch (error) {
    console.error('Error adding suppression:', error);
    res.status(500).json({ error: 'Failed to add suppression' });
  }
});

app.delete('/api/email/suppressions/:email', verifyToken, async (req, res) => {
  try {
    const which = { ownerUid: req.user.uid, email: String(req.params.email).toLowerCase() };
    const found = await EmailSuppression.findOne(which);
    if (found && found.reason !== 'manual') return res.status(409).json({ error: 'This person asked not to be emailed, so the address stays on the list.' });
    await EmailSuppression.deleteOne(which);
    res.json({ message: 'Removed from suppression list' });
  } catch (error) {
    console.error('Error removing suppression:', error);
    res.status(500).json({ error: 'Failed to remove suppression' });
  }
});

async function suppressFromUnsubscribeToken(token) {
  const { campaignId, email } = require('./utils/emailCampaignFlow').parseUnsubscribeToken(token);
  const campaign = await EmailCampaign.findById(campaignId).select('ownerUid recipients.email').lean();
  if (!campaign || !campaign.recipients.some(r => r.email.toLowerCase() === email)) {
    throw Object.assign(new Error('Invalid unsubscribe link'), { status: 400 });
  }
  await EmailSuppression.findOneAndUpdate(
    { ownerUid: campaign.ownerUid, email },
    { reason: 'unsubscribed', campaignId },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

function unsubscribeError(res, err) {
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Could not unsubscribe' });
}

// Human confirmation page posts JSON; the recipient is always taken from the signed token.
app.post('/api/email/unsubscribe', async (req, res) => {
  try {
    await suppressFromUnsubscribeToken(req.body?.token);
    res.json({ message: 'Unsubscribed successfully' });
  } catch (err) { unsubscribeError(res, err); }
});

// RFC 8058: a mail client POSTs List-Unsubscribe=One-Click to this URL.
// A GET is safe and opens the human confirmation page without changing data.
app.get('/api/email/unsubscribe/one-click', (req, res) => {
  const token = req.query?.token;
  if (typeof token !== 'string' || token.length > 2048) return res.status(400).json({ error: 'Invalid unsubscribe link' });
  res.redirect(302, `${safeFrontendUrl()}/unsubscribe?token=${encodeURIComponent(token)}`);
});

function parseOneClickBody(req, res, next) {
  if (req.is('application/x-www-form-urlencoded')) return express.urlencoded({ extended: false, limit: '1kb' })(req, res, next);
  if (req.is('multipart/form-data')) {
    return require('multer')({ limits: { fields: 1, fieldSize: 100, parts: 1 } }).none()(req, res, next);
  }
  return res.status(415).json({ error: 'Unsupported unsubscribe request' });
}

app.post('/api/email/unsubscribe/one-click', parseOneClickBody, async (req, res) => {
  if (req.body?.['List-Unsubscribe'] !== 'One-Click') {
    return res.status(400).json({ error: 'Invalid one-click unsubscribe request' });
  }
  try {
    await suppressFromUnsubscribeToken(req.query?.token);
    res.set('Cache-Control', 'no-store').json({ message: 'Unsubscribed successfully' });
  } catch (err) { unsubscribeError(res, err); }
});

// --- Campaigns List ---

app.get('/api/email/send-log', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('email_send_log')
      .select('*')
      .eq('user_id', req.user.uid)
      .order('sent_at', { ascending: false })
      .limit(100);

    if (error) throw error;
    res.json({ sendLog: data || [] });
  } catch (error) {
    console.error('Error fetching email send log:', error);
    res.status(500).json({ error: 'Failed to fetch send log' });
  }
});

app.get('/api/email/send-log/:campaignId', verifyToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('email_send_log')
      .select('*')
      .eq('user_id', req.user.uid)
      .eq('campaign_id', req.params.campaignId)
      .single();

    if (error) throw error;
    res.json({ entry: data });
  } catch (error) {
    console.error('Error fetching send log entry:', error);
    res.status(500).json({ error: 'Failed to fetch send log entry' });
  }
});

// A list needs numbers, not up to 500 people per row.
const countOf = (...statuses) => ({ $size: { $filter: { input: '$recipients', cond: { $in: ['$$this.status', statuses] } } } });
const campaignRows = (match, sort, skipped = countOf('suppressed')) => EmailCampaign.aggregate([
  { $match: match }, { $sort: sort }, { $limit: 200 },
  // Campaigns from before messages were frozen take the subject of their draft.
  { $lookup: { from: EmailDraft.collection.name, localField: 'draftId', foreignField: '_id', as: 'draft' } },
  { $project: {
    name: 1, status: 1, draftId: 1, parentCampaignId: 1, scheduledAt: 1, startedAt: 1, sentAt: 1, createdAt: 1, lastError: 1,
    senderEmail: '$snapshot.senderEmail',
    subject: { $ifNull: ['$snapshot.subject', { $first: '$draft.subject' }] },
    total: { $size: '$recipients' }, sent: countOf('sent', 'opened'), failed: countOf('failed'), skipped,
    unclear: countOf('unknown'), waiting: countOf('pending', 'sending'), firstPeople: { $slice: ['$recipients.email', 3] },
  } },
]);

app.get('/api/email/campaigns', verifyToken, async (req, res) => {
  try {
    const allowed = new Set(['queued', 'scheduled', 'sending', 'sent', 'partial', 'failed', 'needs_review', 'cancelled']);
    const statuses = String(req.query.status || '').split(',').filter(Boolean);
    if (statuses.some(status => !allowed.has(status))) return res.status(400).json({ error: 'Invalid status filter' });
    const filter = { ownerUid: req.user.uid };
    if (statuses.length) filter.status = { $in: statuses };
    res.json({ campaigns: await campaignRows(filter, { createdAt: -1 }) });
  } catch (error) {
    console.error('Error fetching campaigns:', error);
    res.status(500).json({ error: 'Failed to fetch campaigns' });
  }
});

app.get('/api/email/campaigns/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid campaign id format' });
    }
    const campaign = await EmailCampaign.findOne({ _id: req.params.id, ownerUid: req.user.uid })
      .populate('draftId');
    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    // Who was already tried again, so nobody gets the same email a third time by mistake.
    const retries = await EmailCampaign.find({ ownerUid: req.user.uid, parentCampaignId: campaign._id })
      .select('createdAt recipients.email').sort({ createdAt: 1 }).lean();
    res.json({ campaign, retries: retries.map((r) => ({ _id: r._id, createdAt: r.createdAt, people: r.recipients.map((p) => p.email) })) });
  } catch (error) {
    console.error('Error fetching campaign:', error);
    res.status(500).json({ error: 'Failed to fetch campaign' });
  }
});

// The email one person got, or will get, made from the message as it was kept.
app.get('/api/email/campaigns/:id/recipients/:recipientId', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id) || !isValidObjectId(req.params.recipientId)) return res.status(400).json({ error: 'Invalid id format' });
    const campaign = await EmailCampaign.findOne({ _id: req.params.id, ownerUid: req.user.uid }).lean();
    const recipient = campaign?.recipients.find((r) => String(r._id) === req.params.recipientId);
    if (!recipient) return res.status(404).json({ error: 'Email not found' });
    if (!campaign.snapshot?.subject && !campaign.snapshot?.bodyHtml) return res.status(404).json({ error: 'The text of this older email was not kept.' });
    let email;
    try { email = require('./utils/emailCampaignFlow').composeMessage({ message: campaign.snapshot, from: campaign.snapshot.senderEmail, recipient }); }
    catch (err) { return res.status(422).json({ error: `This email could not be made: ${err.message}` }); }
    res.json({ email });
  } catch (error) {
    console.error('Error showing a sent email:', error);
    res.status(500).json({ error: 'The email could not be shown' });
  }
});

app.post('/api/email/campaigns/:id/retry', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid campaign id format' });
    const original = await EmailCampaign.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!original) return res.status(404).json({ error: 'Campaign not found' });
    if (!['sent', 'partial', 'failed', 'needs_review'].includes(original.status)) return res.status(409).json({ error: 'Campaign is not finished' });
    const ids = req.body?.recipientIds;
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || ids.some(id => !isValidObjectId(id))) return res.status(400).json({ error: 'Select 1 to 500 recipients' });
    const selected = original.recipients.filter(r => ids.includes(r._id.toString()));
    if (selected.length !== ids.length) return res.status(400).json({ error: 'Invalid recipient selection' });
    if (selected.some(r => !['failed', 'pending', 'unknown'].includes(r.status))) return res.status(400).json({ error: 'Only failed, pending, or unknown recipients can be retried' });
    if (selected.some(r => r.status === 'unknown') && req.body?.includeUnknown !== true) return res.status(409).json({ error: 'Confirm retry of unknown delivery results' });
    const requestId = req.body?.requestId;
    if (requestId && (typeof requestId !== 'string' || requestId.length > 100)) return res.status(400).json({ error: 'Invalid requestId' });
    if (requestId) {
      const existing = await EmailCampaign.findOne({ ownerUid: req.user.uid, requestId });
      if (existing) return res.status(202).json({ campaignId: existing._id, status: existing.status });
    }
    let retryAccount = original.accountId
      ? await EmailAccount.findOne({ _id: original.accountId, ownerUid: req.user.uid }) : null;
    if (!retryAccount) retryAccount = await resolveEmailAccount(EmailAccount, req.user.uid, null);
    if (!retryAccount) return res.status(400).json({ error: 'Configure an email account before retrying' });
    let retry;
    try { retry = await EmailCampaign.create({
      ownerUid: req.user.uid, name: `Retry: ${original.name}`, draftId: original.draftId,
      accountId: retryAccount._id,
      snapshot: { subject: original.snapshot?.subject || '', bodyHtml: original.snapshot?.bodyHtml || '', senderEmail: retryAccount.email },
      parentCampaignId: original._id,
      requestId: requestId || undefined, status: 'queued', scheduledAt: new Date(),
      recipients: selected.map(r => ({ email: r.email, name: r.name, variables: r.variables, status: 'pending' })),
    }); } catch (err) {
      if (err.code === 11000 && requestId) {
        const existing = await EmailCampaign.findOne({ ownerUid: req.user.uid, requestId });
        if (existing) return res.status(202).json({ campaignId: existing._id, status: existing.status });
      }
      throw err;
    }
    try { await scheduleCampaign(retry._id.toString(), new Date()); }
    catch (err) {
      retry.status = 'failed'; retry.lastError = `Could not queue retry: ${err.message}`; await retry.save();
      return res.status(503).json({ error: retry.lastError });
    }
    res.status(202).json({ campaignId: retry._id, status: retry.status, totalRecipients: retry.recipients.length });
  } catch (err) {
    console.error('Error retrying campaign:', err);
    res.status(500).json({ error: 'Failed to retry campaign' });
  }
});

// --- Scheduled Campaigns ---

app.post('/api/email/schedule', verifyToken, async (req, res) => {
  try {
    await migrateLegacyEmailConfig(req.user.uid);
    const { campaign, existing } = await require('./utils/emailCampaignFlow').createCampaign(req.user.uid, req.body, true);
    res.json({ message: existing ? 'Campaign already scheduled' : 'Campaign scheduled successfully', campaignId: campaign._id, status: campaign.status, scheduledAt: campaign.scheduledAt });
  } catch (err) {
    if (!err.status) console.error('Error scheduling campaign:', err);
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get('/api/email/scheduled', verifyToken, async (req, res) => {
  try {
    // Nothing is marked before it is sent, so those who will be skipped are counted now.
    const stopped = (await EmailSuppression.find({ ownerUid: req.user.uid }).select('email').lean()).map((s) => s.email);
    const willSkip = { $size: { $filter: { input: '$recipients', cond: { $in: [{ $toLower: '$$this.email' }, stopped] } } } };
    res.json({ campaigns: await campaignRows({ ownerUid: req.user.uid, status: 'scheduled' }, { scheduledAt: 1 }, willSkip) });
  } catch (error) {
    console.error('Error fetching scheduled campaigns:', error);
    res.status(500).json({ error: 'Failed to fetch scheduled campaigns' });
  }
});

app.put('/api/email/schedule/:campaignId', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.campaignId)) return res.status(400).json({ error: 'Invalid campaign id format' });
    const scheduledAt = new Date(req.body?.scheduledAt || NaN);
    if (!Number.isFinite(scheduledAt.getTime())) return res.status(400).json({ error: 'Choose a date and a time.' });
    if (scheduledAt <= new Date()) return res.status(400).json({ error: 'That time has passed. Choose a later one.' });
    const which = { _id: req.params.campaignId, ownerUid: req.user.uid };
    // The worker only takes a campaign whose time has come, so moving the time first is safe.
    const campaign = await EmailCampaign.findOneAndUpdate({ ...which, status: 'scheduled' }, { $set: { scheduledAt } }, { returnDocument: 'after' });
    if (!campaign) {
      const exists = await EmailCampaign.exists(which);
      return res.status(exists ? 409 : 404).json({ error: exists ? 'These emails are no longer waiting to be sent.' : 'Campaign not found' });
    }
    await scheduleCampaign(String(campaign._id), scheduledAt);
    res.json({ scheduledAt: campaign.scheduledAt });
  } catch (error) {
    console.error('Error moving scheduled campaign:', error);
    res.status(500).json({ error: 'The time could not be changed. Try again.' });
  }
});

// Takes a scheduled mailing back to the composer: nothing is sent, and the
// message is a draft again exactly as it was scheduled.
app.post('/api/email/schedule/:campaignId/edit', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.campaignId)) return res.status(400).json({ error: 'Invalid campaign id format' });
    const which = { _id: req.params.campaignId, ownerUid: req.user.uid };
    const campaign = await EmailCampaign.findOneAndUpdate({ ...which, status: 'scheduled' }, { $set: { status: 'cancelled' } }, { returnDocument: 'after' });
    if (!campaign) {
      const exists = await EmailCampaign.exists(which);
      return res.status(exists ? 409 : 404).json({ error: exists ? 'These emails are no longer waiting to be sent.' : 'Campaign not found' });
    }
    await cancelScheduledCampaign(String(campaign._id)).catch((err) => console.error('Could not remove cancelled Agenda job:', err));
    let draft = await EmailDraft.findOne({ _id: campaign.draftId, ownerUid: req.user.uid });
    const { subject, bodyHtml } = campaign.snapshot || {};
    if ((subject || bodyHtml) && (!draft || draft.subject !== subject || draft.bodyHtml !== bodyHtml)) {
      draft = await EmailDraft.create({ ownerUid: req.user.uid, subject, bodyHtml, accountId: campaign.accountId });
    }
    if (!draft) return res.status(404).json({ error: 'The message of this older email no longer exists. The schedule was cancelled.' });
    res.json({ draftId: draft._id });
  } catch (error) {
    console.error('Error reopening scheduled campaign:', error);
    res.status(500).json({ error: 'The emails could not be opened. Try again.' });
  }
});

app.delete('/api/email/schedule/:campaignId', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.campaignId)) {
      return res.status(400).json({ error: 'Invalid campaign id format' });
    }
    const campaign = await EmailCampaign.findOne({
      _id: req.params.campaignId,
      ownerUid: req.user.uid,
    });
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    if (campaign.status !== 'scheduled') {
      return res.status(400).json({ error: 'Campaign is not scheduled' });
    }

    const changed = await EmailCampaign.findOneAndUpdate(
      { _id: campaign._id, ownerUid: req.user.uid, status: 'scheduled' },
      { $set: { status: 'cancelled' } }, { returnDocument: 'after' }
    );
    if (!changed) return res.status(409).json({ error: 'Campaign has started sending' });
    try { await cancelScheduledCampaign(campaign._id.toString()); }
    catch (err) { console.error('Could not remove cancelled Agenda job:', err); }

    res.json({ message: 'Scheduled campaign cancelled' });
  } catch (error) {
    console.error('Error cancelling scheduled campaign:', error);
    res.status(500).json({ error: 'Failed to cancel scheduled campaign' });
  }
});

// ==========================================
// CLOUDINARY + IMAGE PROCESSING ENDPOINTS
// ==========================================

let _upload = null;
function getUpload() {
  if (!_upload) {
    const multer = require('multer');
    const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    _upload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (req, file, cb) => {
        if (ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new Error('Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed.'), false);
        }
      },
    });
  }
  return _upload;
}

function getCloudinary() {
  try {
    return require('cloudinary').v2;
  } catch (_) {
    return null;
  }
}

function configureCloudinary() {
  const cloudinary = getCloudinary();
  if (!cloudinary) return null;

  const cloudName = process.env.CLOUDINARY_CLOUDNAME || process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECREAT || process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) return null;

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  return cloudinary;
}

// GET /api/cloudinary/status — check if Cloudinary is configured
app.get('/api/cloudinary/status', verifyToken, async (req, res) => {
  try {
    const cloudinary = configureCloudinary();
    if (!cloudinary) {
      return res.json({ configured: false, message: 'Cloudinary not installed or env vars not set' });
    }

    const cloudName = process.env.CLOUDINARY_CLOUDNAME || process.env.CLOUDINARY_CLOUD_NAME;
    const result = await cloudinary.api.ping();
    res.json({ configured: true, cloudName, status: result.status });
  } catch (error) {
    res.json({ configured: false, message: error.message });
  }
});

// POST /api/cloudinary/avatar — upload user avatar with Sharp + WebP compression
app.post('/api/cloudinary/avatar', verifyToken, (req, res, next) => { getUpload().single('file')(req, res, next); }, async (req, res) => {
  try {
    const cloudinary = configureCloudinary();
    if (!cloudinary) {
      return res.status(500).json({ error: 'Cloudinary not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET env vars.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }
    if (!supabase) return res.status(503).json({ error: 'Profile storage is unavailable' });

    const userId = req.user.uid;
    const publicId = `avatars/${userId}`;

    // The 112px avatar renders sharply at 256px on high-density screens.
    const { compressAvatar } = require('./utils/avatarImage');
    const compressed = await compressAvatar(req.file.buffer);
    const compressedBuffer = compressed.buffer;
    const sizeKb = Math.ceil(compressedBuffer.length / 1024);

    // Upload to Cloudinary with user-scoped public_id.
    // overwrite + invalidate: changing the image replaces the old one
    // everywhere (no stale CDN copy).
    const uploadResult = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          overwrite: true,
          invalidate: true,
          resource_type: 'image',
          format: 'webp',
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      uploadStream.end(compressedBuffer);
    });

    // Cloudinary's secure_url includes the new asset version. Persist it so
    // refreshed pages bypass old browser and CDN copies.
    const { error: profileErr } = await supabase
      .from('profiles')
      .upsert({ id: userId, email: req.user.email || null, avatar_url: uploadResult.secure_url, updated_at: new Date().toISOString() });
    if (profileErr) throw new Error(`Could not save profile photo: ${profileErr.message}`);

    res.json({
      secure_url: uploadResult.secure_url,
      public_id: uploadResult.public_id,
      version: uploadResult.version,
      format: 'webp',
      size_kb: sizeKb,
      width: compressed.width,
      height: compressed.height,
      quality: compressed.quality,
    });
  } catch (error) {
    console.error('Avatar upload error:', error);
    res.status(500).json({ error: 'Failed to upload avatar: ' + error.message });
  }
});

// DELETE /api/cloudinary/avatar — remove user avatar from Cloudinary + Supabase
app.delete('/api/cloudinary/avatar', verifyToken, async (req, res) => {
  try {
    const cloudinary = configureCloudinary();
    if (!cloudinary) {
      return res.status(500).json({ error: 'Cloudinary not configured' });
    }

    const userId = req.user.uid;
    const publicId = `avatars/${userId}`;

    const destroyResult = await cloudinary.uploader.destroy(publicId);

    // Clear avatar_url in Supabase
    try {
      await supabase
        .from('profiles')
        .update({ avatar_url: null, updated_at: new Date().toISOString() })
        .eq('id', userId);
    } catch (supabaseErr) {
      console.warn('Failed to clear profile avatar_url in Supabase:', supabaseErr.message);
    }

    res.json({ result: destroyResult.result, publicId });
  } catch (error) {
    console.error('Avatar delete error:', error);
    res.status(500).json({ error: 'Failed to delete avatar' });
  }
});

// POST /api/cloudinary/upload — generic file upload (non-avatar)
app.post('/api/cloudinary/upload', verifyToken, (req, res, next) => { getUpload().single('file')(req, res, next); }, async (req, res) => {
  try {
    const cloudinary = configureCloudinary();
    if (!cloudinary) {
      return res.status(500).json({ error: 'Cloudinary not configured' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    // Allowlisted folders only — the raw client value previously flowed
    // straight into Cloudinary (path traversal / arbitrary folder names).
    const ALLOWED_FOLDERS = new Set(['leddger-ai', 'avatars', 'templates', 'spreadsheets']);
    const requestedFolder = String(req.body.folder || 'leddger-ai');
    if (!ALLOWED_FOLDERS.has(requestedFolder)) {
      return res.status(400).json({ error: 'Invalid folder' });
    }
    const folder = requestedFolder;
    const uploadResult = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'auto',
          transformation: [{ quality: 'auto', fetch_format: 'auto' }],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      uploadStream.end(req.file.buffer);
    });

    res.json({
      secure_url: uploadResult.secure_url,
      public_id: uploadResult.public_id,
      format: uploadResult.format,
      width: uploadResult.width,
      height: uploadResult.height,
      bytes: uploadResult.bytes,
    });
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    res.status(500).json({ error: 'Failed to upload file' });
  }
});

// DELETE /api/cloudinary/:publicId — scoped asset delete (own assets only).
// publicIds are predictable (avatars/<uid>), so unrestricted deletes let any
// authed user destroy anyone's avatar. Only the caller's own avatar prefix
// and uids namespaced to them are deletable here.
app.delete('/api/cloudinary/:publicId', verifyToken, async (req, res) => {
  try {
    const cloudinary = configureCloudinary();
    if (!cloudinary) {
      return res.status(500).json({ error: 'Cloudinary not configured' });
    }

    const publicId = decodeURIComponent(req.params.publicId);
    const ownAvatar = `avatars/${req.user.uid}`;
    const ownNamespace = `${req.user.uid}/`;
    if (publicId !== ownAvatar && !publicId.startsWith(ownNamespace)) {
      return res.status(403).json({ error: 'You can only delete your own assets' });
    }
    const result = await cloudinary.uploader.destroy(publicId);
    res.json({ result: result.result, publicId });
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    res.status(500).json({ error: 'Failed to delete asset' });
  }
});

// ==========================================
// USER PROFILE ENDPOINTS
// ==========================================

// GET /api/user/profile — fetch current user's profile from Supabase
app.get('/api/user/profile', verifyToken, async (req, res) => {
  try {
    const userId = req.user.uid;
    const profile = await getOrCreateUser(userId, req.user.email);

    res.json({
      id: profile?.id || userId,
      email: profile?.email || req.user.email || '',
      display_name: profile?.display_name || '',
      avatar_url: profile?.avatar_url || null,
      timezone: profile?.timezone || null,
      departments: profile?.departments || [],
      role: profile?.role || 'owner',
      is_admin: isAdmin(req.user),
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// PUT /api/user/profile — update display name, avatar_url, and/or timezone
app.put('/api/user/profile', verifyToken, async (req, res) => {
  try {
    const userId = req.user.uid;
    const { display_name, avatar_url, timezone } = req.body || {};

    // avatar_url is rendered as <img src> — only accept plain https URLs so
    // arbitrary strings can't become tracking/phishing or javascript: sources.
    // (The /cloudinary/avatar upload endpoint sets the real avatar itself.)
    if (avatar_url !== undefined && avatar_url !== null && avatar_url !== '') {
      let ok = false;
      try {
        const u = new URL(String(avatar_url));
        ok = u.protocol === 'https:' && !/[\s<>"']/.test(String(avatar_url));
      } catch { ok = false; }
      if (!ok) {
        return res.status(400).json({ error: 'avatar_url must be a valid https URL' });
      }
    }

    const updates = { updated_at: new Date().toISOString() };
    if (display_name !== undefined) updates.display_name = display_name;
    if (avatar_url !== undefined) updates.avatar_url = avatar_url;
    if (timezone !== undefined) updates.timezone = timezone;

    const runUpdate = (fields) => supabase
      .from('profiles')
      .update(fields)
      .eq('id', userId)
      .select('*')
      .single();

    let { data, error } = await runUpdate(updates);
    let warning;

    // Databases created before the timezone migration lack the column.
    // Save everything else instead of failing the whole profile update.
    if (error && 'timezone' in updates && /timezone/i.test(error.message || '')) {
      const { timezone: _skipped, ...withoutTimezone } = updates;
      ({ data, error } = await runUpdate(withoutTimezone));
      warning = 'Timezone was not saved: run the profiles.timezone migration in server/supabase_schema.sql.';
    }

    if (error) {
      return res.status(400).json({ error: 'Failed to update profile: ' + error.message });
    }

    res.json({
      ...(warning ? { warning } : {}),
      id: data.id,
      email: data.email,
      display_name: data.display_name,
      avatar_url: data.avatar_url,
      timezone: data.timezone || null,
      departments: data.departments || [],
    });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

const OTP_ACTION_LABELS = {
  delete_data: 'Delete All Data',
  delete_account: 'Delete Account',
};

// POST /api/user/send-otp — issues a one-time verification code, required
// before DELETE /api/user/data or DELETE /api/user/account will proceed.
app.post('/api/user/send-otp', verifyToken, async (req, res) => {
  try {
    const { action } = req.body || {};
    const actionLabel = OTP_ACTION_LABELS[action];
    if (!actionLabel) {
      return res.status(400).json({ error: 'Invalid action. Must be "delete_data" or "delete_account".' });
    }

    const result = await createOtpChallenge(req.user.uid, action);

    if (result.locked || result.rateLimited) {
      return res.status(429).json({
        error: result.locked
          ? 'Too many failed attempts. Please try again later.'
          : 'Please wait before requesting another code.',
        retryAfterSeconds: Math.ceil(result.retryAfterMs / 1000),
      });
    }

    await sendOtpEmail(req.user.email, result.otp, actionLabel);

    res.json({ success: true, message: `OTP sent to ${req.user.email}` });
  } catch (error) {
    console.error('Error sending OTP:', error.message);
    res.status(500).json({ error: 'Failed to send verification code. Please try again.' });
  }
});

// Deletes everything a person saved, for both endpoints below. Their profile and
// sign-in are handled there.
async function wipeUserData(userId) {
  const deleted = { supabase: [], mongodb: [], cloudinary: [] };

  // First, while the saved tokens still exist: withdraw access at Google.
  try { await revokeTokens(userId); } catch { /* non-fatal */ }
  try { await require('./utils/googleCalendar').disconnect(userId); } catch { /* non-fatal */ }

  for (const table of ['form_drafts', 'form_submissions', 'meetings', 'alerts', 'candidates', 'email_send_log']) {
    const { error } = await supabase.from(table).delete().eq('user_id', userId);
    if (!error) deleted.supabase.push(table);
  }

  // Every collection that belongs to a person. A failure is reported per
  // collection, so a partial wipe is visible.
  const RecruiterSubmission = require('./models/RecruiterSubmission');
  const owned = [
    EmailAccount, EmailConfig, EmailDraft, EmailCampaign, EmailSuppression,
    MeetingRate, MeetingSplit, ProjectBudget, CalendarConnection, RemovedCalendarEvent,
    Project, TeamMember, Interview, CandidateNote, KnowledgeDocument,
    require('./models/AuditLog'), Spreadsheet, AnalyticsReport, TemplateData, TemplateSubmission,
    require('./models/GoogleDriveToken'), require('./models/RecruiterCode'), RecruiterSubmission,
  ].map(model => [model.modelName, model, { ownerUid: userId }]);
  for (const [name, model, filter] of [
    ...owned,
    // Applications this user sent to other recruiters as a candidate.
    ['RecruiterSubmission sent', RecruiterSubmission, { submitterUid: userId }],
    ['User', require('./models/User'), { firebaseUid: userId }],
  ]) {
    try {
      const result = await model.deleteMany(filter);
      deleted.mongodb.push(`${name} (${result.deletedCount})`);
    } catch (e) {
      deleted.mongodb.push(`${name} (ERROR: ${e.message})`);
    }
  }

  try {
    const cloudinary = configureCloudinary();
    if (cloudinary) {
      await cloudinary.uploader.destroy(`avatars/${userId}`);
      deleted.cloudinary.push('avatars/' + userId);
    }
  } catch { /* non-fatal */ }
  return deleted;
}

// DELETE /api/user/data — wipe all user data from Supabase + MongoDB + Cloudinary (keeps auth account)
app.delete('/api/user/data', verifyToken, async (req, res) => {
  try {
    const userId = req.user.uid;
    const { confirmEmail, otp } = req.body || {};

    if (!confirmEmail || confirmEmail !== req.user.email) {
      return res.status(400).json({ error: 'Email confirmation does not match your account email.' });
    }

    const otpResult = await verifyOtpChallenge(userId, 'delete_data', otp);
    if (!otpResult.valid) {
      const status = otpResult.reason === 'locked' ? 429 : 400;
      const error = otpResult.reason === 'locked'
        ? 'Too many failed verification attempts. Please try again later.'
        : 'Invalid or expired OTP. Please request a new one.';
      return res.status(status).json({ error });
    }

    const deleted = await wipeUserData(userId);

    // Reset profile (keep row, clear data)
    await supabase.from('profiles').update({
      display_name: null,
      avatar_url: null,
      departments: [],
      updated_at: new Date().toISOString(),
    }).eq('id', userId);
    deleted.supabase.push('profiles (reset)');

    res.json({ success: true, deleted });
  } catch (error) {
    console.error('Error deleting user data:', error);
    res.status(500).json({ error: 'Failed to delete user data: ' + error.message });
  }
});

// DELETE /api/user/account — permanently delete user account + all data
app.delete('/api/user/account', verifyToken, async (req, res) => {
  try {
    const userId = req.user.uid;
    const { confirmEmail, otp } = req.body || {};

    if (!confirmEmail || confirmEmail !== req.user.email) {
      return res.status(400).json({ error: 'Email confirmation does not match your account email.' });
    }

    const otpResult = await verifyOtpChallenge(userId, 'delete_account', otp);
    if (!otpResult.valid) {
      const status = otpResult.reason === 'locked' ? 429 : 400;
      const error = otpResult.reason === 'locked'
        ? 'Too many failed verification attempts. Please try again later.'
        : 'Invalid or expired OTP. Please request a new one.';
      return res.status(status).json({ error });
    }

    const deleted = await wipeUserData(userId);

    await supabase.from('profiles').delete().eq('id', userId);
    deleted.supabase.push('profiles (deleted)');

    // Delete the auth account from Supabase
    const { error: authDeleteError } = await supabase.auth.admin.deleteUser(userId);
    if (authDeleteError) {
      console.error('Failed to delete auth account:', authDeleteError);
      return res.status(500).json({
        error: 'User data was deleted but failed to delete auth account: ' + authDeleteError.message,
        deleted,
      });
    }

    res.json({ success: true, accountDeleted: true, deleted });
  } catch (error) {
    console.error('Error deleting user account:', error);
    res.status(500).json({ error: 'Failed to delete account: ' + error.message });
  }
});

// ==========================================
// ANALYTICS API ENDPOINTS
// ==========================================

/**
 * POST /api/analytics/sync
 * Backfill existing Supabase templates and submissions to MongoDB
 * Called once by the user to migrate historical data
 */
app.post('/api/analytics/sync', verifyToken, async (req, res) => {
  try {
    const { data: drafts, error: draftsError } = await supabase
      .from('form_drafts')
      .select('*')
      .eq('user_id', req.user.uid);

    if (draftsError) throw draftsError;

    let templatesSynced = 0;
    for (const draft of (drafts || [])) {
      await TemplateData.findOneAndUpdate(
        { draftId: draft.draft_id },
        {
          ownerUid: req.user.uid,
          title: draft.title,
          templateType: draft.template_type || 'unknown',
          config: draft.config,
          status: draft.status || 'draft',
          source: 'created',
          expiresAt: draft.expires_at,
          createdAt: draft.created_at,
        },
        { upsert: true, new: true }
      );
      templatesSynced++;
    }

    const { data: submissions, error: subError } = await supabase
      .from('form_submissions')
      .select('*')
      .eq('user_id', req.user.uid);

    if (subError) throw subError;

    let submissionsSynced = 0;
    for (const sub of (submissions || [])) {
      // Scope the existence check to this user: another user's row with the
      // same id must not block a legitimate sync (or leak across accounts).
      const exists = await TemplateSubmission.findOne({ submissionId: sub.submission_id, ownerUid: req.user.uid });
      if (!exists) {
        await TemplateSubmission.create({
          submissionId: sub.submission_id,
          draftId: sub.draft_id,
          ownerUid: req.user.uid,
          templateType: sub.template_type || 'unknown',
          title: sub.title,
          submittedData: sub.submitted_data,
          submittedAt: sub.submitted_at,
        });
        submissionsSynced++;
      }
    }

    res.json({
      message: 'Sync complete',
      templatesSynced,
      submissionsSynced,
    });
  } catch (error) {
    console.error('Error during analytics sync:', error);
    res.status(500).json({ error: 'Failed to sync analytics data' });
  }
});

/**
 * GET /api/analytics/overview
 * Get KPI summary across all user templates
 */
app.get('/api/analytics/overview', verifyToken, async (req, res) => {
  try {
    const stats = await getOverviewStats(req.user.uid);
    res.json(stats);
  } catch (error) {
    console.error('Error fetching analytics overview:', error);
    res.status(500).json({ error: 'Failed to fetch analytics overview' });
  }
});

/**
 * GET /api/analytics/templates
 * List all user templates with submission counts
 */
app.get('/api/analytics/templates', verifyToken, async (req, res) => {
  try {
    const templates = await getTemplatesWithStats(req.user.uid);
    res.json({ templates });
  } catch (error) {
    console.error('Error fetching analytics templates:', error);
    res.status(500).json({ error: 'Failed to fetch templates' });
  }
});

/**
 * GET /api/analytics/templates/:draftId
 * Get detailed analytics for a specific template
 */
app.get('/api/analytics/templates/:draftId', verifyToken, async (req, res) => {
  try {
    const detail = await getTemplateDetail(req.user.uid, req.params.draftId);
    if (!detail) {
      return res.status(404).json({ error: 'Template not found' });
    }
    res.json(detail);
  } catch (error) {
    console.error('Error fetching template detail:', error);
    res.status(500).json({ error: 'Failed to fetch template detail' });
  }
});

/**
 * GET /api/analytics/templates/:draftId/submissions
 * Get paginated raw submissions for a template
 */
app.get('/api/analytics/templates/:draftId/submissions', verifyToken, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const result = await getTemplateSubmissions(req.user.uid, req.params.draftId, page, limit);
    res.json(result);
  } catch (error) {
    console.error('Error fetching template submissions:', error);
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

/**
 * GET /api/analytics/templates/:draftId/field-analysis
 * Get per-field analysis for a template (rating distributions, completion rates)
 */
app.get('/api/analytics/templates/:draftId/field-analysis', verifyToken, async (req, res) => {
  try {
    const detail = await getTemplateDetail(req.user.uid, req.params.draftId);
    if (!detail) {
      return res.status(404).json({ error: 'Template not found' });
    }
    res.json({ fieldStats: detail.fieldStats, enabledFields: detail.enabledFields });
  } catch (error) {
    console.error('Error fetching field analysis:', error);
    res.status(500).json({ error: 'Failed to fetch field analysis' });
  }
});

/**
 * GET /api/analytics/templates/:draftId/github
 * Get GitHub role & tech stack analysis for a template
 * Analyzes GitHub profiles from form submissions
 */
app.get('/api/analytics/templates/:draftId/github', verifyToken, async (req, res) => {
  try {
    const result = await analyzeTemplateGitHub(req.user.uid, req.params.draftId);
    res.json(result);
  } catch (error) {
    console.error('Error fetching GitHub analytics:', error);
    res.status(500).json({ error: 'Failed to fetch GitHub analytics' });
  }
});

/**
 * GET /api/analytics/trends
 * Get submission trends over time (default: last 30 days)
 */
app.get('/api/analytics/trends', verifyToken, async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const trends = await getSubmissionTrends(req.user.uid, days);
    const typeDistribution = await getTemplateTypeDistribution(req.user.uid);
    res.json({ trends, typeDistribution });
  } catch (error) {
    console.error('Error fetching analytics trends:', error);
    res.status(500).json({ error: 'Failed to fetch trends' });
  }
});

// ==========================================
// GOOGLE DRIVE INTEGRATION ENDPOINTS
// ==========================================

/**
 * GET /api/google-drive/auth
 * Returns Google OAuth URL for Drive connection
 */
app.get('/api/google-drive/auth', verifyToken, (req, res) => {
  try {
    const state = signDriveState(req.user.uid);
    const authUrl = getAuthUrl(state);
    res.json({ authUrl });
  } catch (error) {
    console.error('Error generating Google Drive auth URL:', error);
    res.status(500).json({ error: 'Failed to generate auth URL' });
  }
});

/**
 * GET /api/google-drive/callback
 * OAuth callback — exchanges code for tokens, stores them, redirects to frontend
 */
app.get('/api/google-drive/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!code || !state) {
    return res.status(400).send('Missing code or state parameter');
  }

  // Verify the signed, expiring state before trusting the uid it carries
  const ownerUid = verifyDriveState(state);
  if (!ownerUid) {
    return res.status(400).send('Invalid or expired state parameter');
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    if (!tokens || !tokens.refresh_token) {
      throw new Error('no refresh_token returned — reconnect with consent');
    }
    await storeTokens(ownerUid, tokens);

    res.redirect(`${safeFrontendUrl()}/dashboard/settings/integrations?drive=connected`);
  } catch (error) {
    console.error('Error in Google Drive callback:', error);
    res.redirect(`${safeFrontendUrl()}/dashboard/settings/integrations?drive=error`);
  }
});

/**
 * GET /api/google-drive/status
 * Check if user has Google Drive connected
 */
app.get('/api/google-drive/status', verifyToken, async (req, res) => {
  try {
    const status = await getDriveStatus(req.user.uid);
    res.json(status);
  } catch (error) {
    console.error('Error checking Google Drive status:', error);
    res.status(500).json({ error: 'Failed to check Drive status' });
  }
});

/**
 * DELETE /api/google-drive/disconnect
 * Revoke tokens and delete from database
 */
app.delete('/api/google-drive/disconnect', verifyToken, async (req, res) => {
  try {
    await revokeTokens(req.user.uid);
    res.json({ success: true, message: 'Google Drive disconnected successfully' });
  } catch (error) {
    console.error('Error disconnecting Google Drive:', error);
    res.status(500).json({ error: 'Failed to disconnect Google Drive' });
  }
});

/**
 * POST /api/analytics/export/overview/drive
 * Export overview analytics to Google Drive as CSV or JSON
 */
app.post('/api/analytics/export/overview/drive', verifyToken, async (req, res) => {
  try {
    const { format = 'csv', convertToSheet = true } = req.body;

    const exportData = await buildOverviewExportData(req.user.uid);

    if (format === 'json') {
      const jsonContent = overviewToJson(exportData);
      const result = await uploadJSONToDrive(req.user.uid, jsonContent, `analytics-overview-${Date.now()}.json`);
      res.json({ success: true, ...result });
    } else {
      const csvContent = overviewToCsv(exportData);
      const result = await uploadCSVToDrive(req.user.uid, csvContent, `analytics-overview-${Date.now()}.csv`, convertToSheet);
      res.json({ success: true, ...result });
    }
  } catch (error) {
    console.error('Error exporting overview to Drive:', error);
    if (error.message?.includes('not connected')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to export to Google Drive' });
  }
});

/**
 * POST /api/analytics/templates/:draftId/export/drive
 * Export template detail analytics to Google Drive
 */
app.post('/api/analytics/templates/:draftId/export/drive', verifyToken, async (req, res) => {
  try {
    const { format = 'csv', convertToSheet = true } = req.body;

    const exportData = await buildTemplateExportData(req.user.uid, req.params.draftId);
    if (!exportData) {
      return res.status(404).json({ error: 'Template not found' });
    }

    if (format === 'json') {
      const jsonContent = templateToJson(exportData);
      const result = await uploadJSONToDrive(req.user.uid, jsonContent, `template-${req.params.draftId}-${Date.now()}.json`);
      res.json({ success: true, ...result });
    } else {
      const csvContent = templateToCsv(exportData);
      const baseName = slugify(exportData.detail.title);
      const result = await uploadCSVToDrive(req.user.uid, csvContent, `template-${baseName}-${Date.now()}.csv`, convertToSheet);
      res.json({ success: true, ...result });
    }
  } catch (error) {
    console.error('Error exporting template to Drive:', error);
    if (error.message?.includes('not connected')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to export to Google Drive' });
  }
});

// ===========================================================================
// Analytics Phase 5 — Local Download Exports (CSV / JSON / PDF)
// ===========================================================================

const VALID_EXPORT_FORMATS = ['csv', 'json', 'pdf'];
const MAX_REPORT_RECIPIENTS = 20;

// Normalize + validate report recipients: lowercase, trim, valid emails only,
// capped so a typo or hostile list can't turn the scheduler into a spam cannon.
function normalizeRecipients(list) {
  if (!Array.isArray(list)) return { error: 'recipientEmails must be a non-empty array' };
  const clean = [...new Set(
    list.map((e) => String(e || '').trim().toLowerCase()).filter((e) => e && isValidEmail(e))
  )];
  if (clean.length === 0) return { error: 'recipientEmails must contain at least one valid email' };
  if (clean.length > MAX_REPORT_RECIPIENTS) {
    return { error: `recipientEmails is limited to ${MAX_REPORT_RECIPIENTS} addresses` };
  }
  return { emails: clean };
}

function resolveExportFormat(query) {
  const format = String(query.format || 'csv').toLowerCase();
  return VALID_EXPORT_FORMATS.includes(format) ? format : 'csv';
}

function sendExportFile(res, content, mimeType, filename) {
  const isBuffer = Buffer.isBuffer(content);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  if (isBuffer) {
    res.setHeader('Content-Length', content.length);
    res.send(content);
  } else {
    res.setHeader('Content-Length', Buffer.byteLength(content));
    res.send(content);
  }
}

/**
 * GET /api/analytics/export/overview?format=csv|json|pdf
 * Download the overview analytics report as a local file.
 */
app.get('/api/analytics/export/overview', verifyToken, async (req, res) => {
  try {
    const format = resolveExportFormat(req.query);
    const data = await buildOverviewExportData(req.user.uid);

    if (format === 'json') {
      sendExportFile(res, overviewToJson(data), 'application/json', `analytics-overview-${Date.now()}.json`);
    } else if (format === 'pdf') {
      const { overviewToPdf } = require('./utils/analyticsExport');
      const pdf = await overviewToPdf(data);
      sendExportFile(res, pdf, 'application/pdf', `analytics-overview-${Date.now()}.pdf`);
    } else {
      sendExportFile(res, overviewToCsv(data), 'text/csv', `analytics-overview-${Date.now()}.csv`);
    }
  } catch (error) {
    console.error('Error downloading overview export:', error);
    res.status(500).json({ error: 'Failed to generate export' });
  }
});

/**
 * GET /api/analytics/export/templates/:draftId?format=csv|json|pdf
 * Download a per-template analytics report as a local file.
 */
app.get('/api/analytics/export/templates/:draftId', verifyToken, async (req, res) => {
  try {
    const format = resolveExportFormat(req.query);
    const data = await buildTemplateExportData(req.user.uid, req.params.draftId);
    if (!data) {
      return res.status(404).json({ error: 'Template not found' });
    }
    const baseName = slugify(data.detail.title);

    if (format === 'json') {
      sendExportFile(res, templateToJson(data), 'application/json', `template-${baseName}-${Date.now()}.json`);
    } else if (format === 'pdf') {
      const { templateToPdf } = require('./utils/analyticsExport');
      const pdf = await templateToPdf(data);
      sendExportFile(res, pdf, 'application/pdf', `template-${baseName}-${Date.now()}.pdf`);
    } else {
      sendExportFile(res, templateToCsv(data), 'text/csv', `template-${baseName}-${Date.now()}.csv`);
    }
  } catch (error) {
    console.error('Error downloading template export:', error);
    res.status(500).json({ error: 'Failed to generate export' });
  }
});

// ===========================================================================
// Analytics Phase 5 — Scheduled Reports (recurring email delivery)
// ===========================================================================

const VALID_REPORT_FREQUENCIES = ['daily', 'weekly', 'monthly'];
const VALID_REPORT_SCOPES = ['overview', 'template'];

/**
 * POST /api/analytics/reports
 * Create a scheduled, recurring analytics report emailed to the user.
 */
app.post('/api/analytics/reports', verifyToken, async (req, res) => {
  try {
    const { name, frequency, scope, draftId, format, recipientEmails } = req.body;

    if (!VALID_REPORT_FREQUENCIES.includes(frequency)) {
      return res.status(400).json({ error: 'frequency must be one of: daily, weekly, monthly' });
    }
    if (!VALID_REPORT_SCOPES.includes(scope)) {
      return res.status(400).json({ error: 'scope must be one of: overview, template' });
    }
    if (scope === 'template' && !draftId) {
      return res.status(400).json({ error: 'draftId is required when scope is "template"' });
    }
    if (scope === 'template') {
      const exists = await TemplateData.findOne({ ownerUid: req.user.uid, draftId });
      if (!exists) return res.status(404).json({ error: 'Template not found' });
    }
    const normalized = normalizeRecipients(recipientEmails);
    if (normalized.error) {
      return res.status(400).json({ error: normalized.error });
    }

    const report = await AnalyticsReport.create({
      ownerUid: req.user.uid,
      name: name || `${scope} report`,
      frequency,
      scope,
      draftId: scope === 'template' ? draftId : null,
      format: VALID_EXPORT_FORMATS.includes(format) ? format : 'csv',
      recipientEmails: normalized.emails,
      status: 'active',
    });

    await scheduleAnalyticsReport(report._id.toString(), frequency);

    res.json({ message: 'Scheduled report created', report });
  } catch (error) {
    console.error('Error creating analytics report:', error);
    res.status(500).json({ error: 'Failed to create scheduled report' });
  }
});

/**
 * GET /api/analytics/reports
 * List all scheduled reports for the authenticated user.
 */
app.get('/api/analytics/reports', verifyToken, async (req, res) => {
  try {
    const reports = await AnalyticsReport.find({ ownerUid: req.user.uid }).sort({ createdAt: -1 });
    res.json({ reports });
  } catch (error) {
    console.error('Error fetching analytics reports:', error);
    res.status(500).json({ error: 'Failed to fetch scheduled reports' });
  }
});

/**
 * PUT /api/analytics/reports/:id
 * Update a scheduled report (pause/resume, edit recipients/frequency/format).
 * Reschedules the Agenda job when frequency changes or the report is resumed.
 */
app.put('/api/analytics/reports/:id', verifyToken, async (req, res) => {
  try {
    const report = await AnalyticsReport.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!report) return res.status(404).json({ error: 'Report not found' });

    const { name, frequency, format, recipientEmails, status } = req.body;

    if (name !== undefined) report.name = name;
    if (VALID_EXPORT_FORMATS.includes(format)) report.format = format;
    if (recipientEmails !== undefined) {
      const normalized = normalizeRecipients(recipientEmails);
      if (normalized.error) {
        return res.status(400).json({ error: normalized.error });
      }
      report.recipientEmails = normalized.emails;
    }

    const freqChanged = VALID_REPORT_FREQUENCIES.includes(frequency) && frequency !== report.frequency;
    if (freqChanged) report.frequency = frequency;

    if (status && ['active', 'paused'].includes(status)) {
      report.status = status;
    }

    await report.save();

    // Reschedule: cancel any existing job, then schedule again if active.
    await cancelAnalyticsReport(report._id.toString());
    if (report.status === 'active') {
      await scheduleAnalyticsReport(report._id.toString(), report.frequency);
    }

    res.json({ message: 'Scheduled report updated', report });
  } catch (error) {
    console.error('Error updating analytics report:', error);
    res.status(500).json({ error: 'Failed to update scheduled report' });
  }
});

/**
 * DELETE /api/analytics/reports/:id
 * Delete a scheduled report and cancel its Agenda job.
 */
app.delete('/api/analytics/reports/:id', verifyToken, async (req, res) => {
  try {
    const report = await AnalyticsReport.findOne({ _id: req.params.id, ownerUid: req.user.uid });
    if (!report) return res.status(404).json({ error: 'Report not found' });

    await cancelAnalyticsReport(report._id.toString());
    await AnalyticsReport.deleteOne({ _id: report._id });

    res.json({ message: 'Scheduled report deleted' });
  } catch (error) {
    console.error('Error deleting analytics report:', error);
    res.status(500).json({ error: 'Failed to delete scheduled report' });
  }
});

const KnowledgeDocument = require('./models/KnowledgeDocument');
const {
  estimateTokens,
  extractTags,
  splitTextRecursively,
  formatSlackMessages,
} = require('./utils/knowledgeSplitter');

let _kbUpload = null;
const { extractDocumentText } = require('./utils/documentText');

function getKbUpload() {
  if (!_kbUpload) {
    const multer = require('multer');
    _kbUpload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    });
  }
  return _kbUpload;
}

// ==========================================
// KNOWLEDGE BASE INGESTION ENDPOINTS (MongoDB)
// ==========================================

app.get('/api/kb/documents', verifyToken, async (req, res) => {
  try {
    const docs = await KnowledgeDocument.find({ ownerUid: req.user.uid })
      .select('-chunks')
      .sort({ created_at: -1 })
      .lean();
    res.json(docs);
  } catch (error) {
    console.error('Error listing KB documents:', error);
    res.status(500).json({ detail: 'Failed to fetch document registry' });
  }
});

app.get('/api/kb/documents/:id', verifyToken, async (req, res) => {
  try {
    const doc = await KnowledgeDocument.findOne({
      ownerUid: req.user.uid,
      document_id: req.params.id,
    }).lean();
    if (!doc) return res.status(404).json({ detail: 'Document not found' });
    res.json(doc);
  } catch (error) {
    console.error('Error fetching KB document:', error);
    res.status(500).json({ detail: 'Failed to retrieve document details' });
  }
});

app.post('/api/kb/ingest/file', verifyToken, (req, res, next) => {
  getKbUpload().single('file')(req, res, next);
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ detail: 'No file uploaded' });
    }

    const scope = req.body.scope || 'team';
    const ownerId = req.body.owner_id || req.user.uid;
    const teamId = req.body.team_id || '';
    const chunkSizeTokens = Number(req.body.chunk_size_tokens) || 750;
    const chunkOverlapTokens = Number(req.body.chunk_overlap_tokens) || 75;
    const fileName = req.file.originalname || 'document.txt';

    let rawText;
    try {
      rawText = await extractDocumentText(req.file.buffer, fileName);
    } catch (parseError) {
      if (parseError.status === 415) return res.status(415).json({ detail: parseError.message });
      console.error('KB text extraction failed:', parseError);
      return res.status(422).json({ detail: 'Could not read text from this file. It may be scanned, encrypted or damaged.' });
    }
    if (!rawText) {
      return res.status(400).json({ detail: 'Uploaded file contains no readable text (scanned PDFs need OCR first).' });
    }

    const documentId = `kb_${uuidv4().slice(0, 12)}`;
    const createdAt = new Date().toISOString();
    const tags = extractTags(rawText);
    const parts = splitTextRecursively(rawText, chunkSizeTokens, chunkOverlapTokens);
    const chunks = parts.map((content, idx) => ({
      chunk_id: `${documentId}_chunk_${idx}`,
      content,
      tokens_count: estimateTokens(content),
      metadata: {
        document_id: documentId,
        scope,
        owner_id: ownerId,
        team_id: teamId,
        tags,
        source_type: 'file',
        created_at: createdAt,
      },
    }));

    const doc = await KnowledgeDocument.create({
      ownerUid: req.user.uid,
      document_id: documentId,
      source_type: 'file',
      file_name: fileName,
      scope,
      owner_id: ownerId,
      team_id: teamId,
      tags,
      total_chunks: chunks.length,
      chunks,
      created_at: createdAt,
    });

    res.status(201).json(doc.toObject());
  } catch (error) {
    console.error('Error ingesting KB file:', error);
    res.status(500).json({ detail: 'Failed to ingest file' });
  }
});

app.post('/api/kb/ingest/slack', verifyToken, async (req, res) => {
  try {
    const { thread_ts, messages, scope = 'team', owner_id, team_id = '' } = req.body;
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ detail: 'messages must be a non-empty array' });
    }

    const compiledText = formatSlackMessages(messages);
    const documentId = `kb_slack_${uuidv4().slice(0, 12)}`;
    const createdAt = new Date().toISOString();
    const ownerId = owner_id || req.user.uid;
    const tags = extractTags(compiledText);
    const parts = splitTextRecursively(compiledText, 750, 75);
    const chunks = parts.map((content, idx) => ({
      chunk_id: `${documentId}_chunk_${idx}`,
      content,
      tokens_count: estimateTokens(content),
      metadata: {
        document_id: documentId,
        scope,
        owner_id: ownerId,
        team_id,
        tags,
        source_type: 'slack',
        thread_ts: thread_ts || '',
        created_at: createdAt,
      },
    }));

    const doc = await KnowledgeDocument.create({
      ownerUid: req.user.uid,
      document_id: documentId,
      source_type: 'slack',
      file_name: `slack-thread-${thread_ts || Date.now()}.txt`,
      scope,
      owner_id: ownerId,
      team_id,
      tags,
      total_chunks: chunks.length,
      chunks,
      created_at: createdAt,
    });

    res.status(201).json(doc.toObject());
  } catch (error) {
    console.error('Error ingesting Slack thread:', error);
    res.status(500).json({ detail: 'Failed to ingest Slack thread' });
  }
});

app.delete('/api/kb/documents/:id', verifyToken, async (req, res) => {
  try {
    const result = await KnowledgeDocument.deleteOne({
      ownerUid: req.user.uid,
      document_id: req.params.id,
    });
    if (result.deletedCount === 0) {
      return res.status(404).json({ detail: 'Document not found' });
    }
    res.json({ deleted: true, document_id: req.params.id });
  } catch (error) {
    console.error('Error deleting KB document:', error);
    res.status(500).json({ detail: 'Failed to delete document' });
  }
});

const Project = require('./models/Project');
const TeamMember = require('./models/TeamMember');
const Interview = require('./models/Interview');
const CandidateNote = require('./models/CandidateNote');
const { meetingsHeld, measureTeam, attendedBy } = require('./utils/teamHours');
const Collaborator = require('./models/Collaborator');
const { isTestContributor, removeTestContributor } = require('./utils/testContributor');
const { askKnowledgeBase } = require('./utils/kbAsk');
const { generateJitsiRoomUrl, buildInterviewIcs } = require('./utils/icsInvite');

// KB RAG Q&A endpoint (Gemini 3.8 Flash + extractive fallback)
app.post('/api/kb/ask', verifyToken, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question || !String(question).trim()) {
      return res.status(400).json({ detail: 'question is required' });
    }
    const result = await askKnowledgeBase({
      ownerUid: req.user.uid,
      question: String(question).trim(),
      apiKey: req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY,
    });
    res.json(result);
  } catch (error) {
    console.error('Error in KB ask:', error);
    res.status(500).json({ detail: 'Failed to answer question' });
  }
});

// ==========================================
// PROJECTS & TEAM MEMBERS CRUD (MongoDB)
// ==========================================

app.get('/api/projects', verifyToken, async (req, res) => {
  try {
    const [projects, budgets] = await Promise.all([
      Project.find({ ownerUid: req.user.uid }).sort({ createdAt: -1 }).lean(),
      ProjectBudget.find({ ownerUid: req.user.uid }).lean(),
    ]);
    // The time budget lives in ProjectBudget (set from the Budgets page or
    // here). Report that value so both pages always show the same number.
    // No time budget means no budget (e.g. after it was deleted on the
    // Budgets page) — never the stale value stored on the project.
    const hoursByName = new Map(budgets.map((b) => [b.project, b.monthlyCap]));
    res.json({
      projects: projects.map((p) => ({ ...p, budget: hoursByName.get(p.name) ?? 0 })),
    });
  } catch (error) {
    console.error('Error listing projects:', error);
    res.status(500).json({ error: 'Failed to list projects' });
  }
});

const PROJECT_STATUSES = ['Active', 'Paused', 'Archived'];
/** A sentence when another project already uses the code or name, or null. */
const projectClash = async (ownerUid, { code, name }, exceptId) => {
  const others = await Project.find({ ownerUid, ...(exceptId && { _id: { $ne: exceptId } }) }).select('code name').lean();
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  if (code && others.some((p) => same(p.code, code))) return `You already have a project with the code ${code}.`;
  if (name && others.some((p) => same(p.name, name))) return `You already have a project called ${name}.`;
  return null;
};

app.post('/api/projects', verifyToken, async (req, res) => {
  try {
    const { lead, status, description } = req.body;
    const code = String(req.body.code || '').trim();
    const name = String(req.body.name || '').trim();
    // Project budget = monthly meeting hours (person-hours), never money.
    const budget = req.body.monthlyHours ?? req.body.budget;
    if (!code || !name) {
      return res.status(400).json({ error: 'code and name are required' });
    }
    // A second project with the same code used to replace the first one.
    const clash = await projectClash(req.user.uid, { code, name });
    if (clash) return res.status(409).json({ error: clash });
    const project = await Project.create({
      ownerUid: req.user.uid,
      code,
      name,
      lead: String(lead || '').trim(),
      budget: Math.max(0, Number(budget) || 0),
      status: PROJECT_STATUSES.includes(status) ? status : 'Active',
      description: String(description || ''),
    });
    // Without a number, a budget already set for this name stays as it is.
    await ProjectBudget.findOneAndUpdate(
      { ownerUid: req.user.uid, project: project.name },
      budget === undefined ? { $setOnInsert: { monthlyCap: 0 } } : { monthlyCap: project.budget },
      { upsert: true }
    );
    res.status(201).json({ project });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'You already have a project with this code.' });
    console.error('Error saving project:', error);
    res.status(500).json({ error: 'Failed to save project' });
  }
});

// Meetings, splits and the budget know a project by its name, so a new name
// goes to all of them.
async function renameProject(ownerUid, from, to) {
  const { error } = await supabase.from('meetings').update({ ai_project: to }).eq('user_id', ownerUid).eq('ai_project', from);
  if (error) throw error;
  await MeetingSplit.updateMany({ ownerUid, 'parts.aiProject': from }, { $set: { 'parts.$[part].aiProject': to } }, { arrayFilters: [{ 'part.aiProject': from }] });
  await ProjectBudget.updateOne({ ownerUid, project: from }, { project: to });
}

app.patch('/api/projects/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid project id' });
    const existing = await Project.findOne({ _id: req.params.id, ownerUid: req.user.uid }).lean();
    if (!existing) return res.status(404).json({ error: 'Project not found' });
    const updates = {};
    const hoursInput = req.body.monthlyHours ?? req.body.budget;
    if (hoursInput !== undefined) updates.budget = Math.max(0, Number(hoursInput) || 0);
    for (const key of ['name', 'code']) {
      if (req.body[key] === undefined) continue;
      updates[key] = String(req.body[key]).trim();
      if (!updates[key]) return res.status(400).json({ error: `A project needs a ${key}.` });
    }
    if (req.body.lead !== undefined) updates.lead = String(req.body.lead).trim();
    if (req.body.status !== undefined) {
      if (!PROJECT_STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'status must be Active, Paused or Archived' });
      updates.status = req.body.status;
    }
    if (req.body.description !== undefined) updates.description = String(req.body.description);

    const clash = await projectClash(req.user.uid, updates, req.params.id);
    if (clash) return res.status(409).json({ error: clash });
    if (updates.name && updates.name !== existing.name) {
      if (await ProjectBudget.exists({ ownerUid: req.user.uid, project: updates.name })) {
        return res.status(409).json({ error: `There is already a time budget called ${updates.name}. Delete it first, or choose another name.` });
      }
      await renameProject(req.user.uid, existing.name, updates.name);
    }
    const project = await Project.findOneAndUpdate(
      { _id: req.params.id, ownerUid: req.user.uid },
      { $set: updates },
      { new: true }
    );
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (updates.budget !== undefined) {
      await ProjectBudget.findOneAndUpdate(
        { ownerUid: req.user.uid, project: project.name },
        { ownerUid: req.user.uid, project: project.name, monthlyCap: project.budget },
        { upsert: true }
      );
      if (updates.budget > 0) await checkBudgetAlerts(req.user.uid, project.name, req.user.email);
    }
    res.json({ project });
  } catch (error) {
    console.error('Error updating project:', error);
    res.status(500).json({ error: 'Failed to update project' });
  }
});

// Only a project without meetings: their hours would be left without a home.
app.delete('/api/projects/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid project id' });
    const project = await Project.findOne({ _id: req.params.id, ownerUid: req.user.uid }).lean();
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const [{ data: used, error }, split] = await Promise.all([
      supabase.from('meetings').select('id').eq('user_id', req.user.uid).eq('ai_project', project.name).limit(1),
      MeetingSplit.exists({ ownerUid: req.user.uid, 'parts.aiProject': project.name }),
    ]);
    if (error) throw error;
    if (used?.length || split) return res.status(409).json({ error: 'This project has meetings. Archive it instead, so their hours stay.' });
    await Project.deleteOne({ _id: project._id });
    await ProjectBudget.deleteOne({ ownerUid: req.user.uid, project: project.name });
    res.json({ deleted: true });
  } catch (error) {
    console.error('Error deleting project:', error);
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

app.get('/api/team-members', verifyToken, async (req, res) => {
  try {
    const [members, meetings] = await Promise.all([
      TeamMember.find({ ownerUid: req.user.uid }).sort({ createdAt: -1 }).lean(),
      meetingsHeld(req.user.uid),
    ]);
    const { measured, coverage } = measureTeam(members, meetings);
    // hours: typed by the person. measured: counted from meetings.
    res.json({ members: members.map((m) => ({ ...m, measured: measured.get(String(m._id)) })), coverage });
  } catch (error) {
    console.error('Error listing team members:', error);
    res.status(500).json({ error: 'Failed to list team members' });
  }
});

app.get('/api/team-members/:id/meetings', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid member id' });
    const member = await TeamMember.findOne({ _id: req.params.id, ownerUid: req.user.uid }).lean();
    if (!member) return res.status(404).json({ error: 'Team member not found' });
    const attended = attendedBy(member.email, await meetingsHeld(req.user.uid));
    res.json({ meetings: attended.map((m) => ({ id: m.id, title: m.title, startTime: m.start_time, minutes: Number(m.duration_minutes) || 0 })) });
  } catch (error) {
    console.error('Error listing meetings of a team member:', error);
    res.status(500).json({ error: 'Failed to load the meetings of this person' });
  }
});

app.post('/api/team-members', verifyToken, async (req, res) => {
  try {
    const { name, email, role, dept, hours, avatar } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'name is required' });
    }
    if (String(email || '').trim() && !isValidEmail(String(email).trim())) return res.status(400).json({ error: 'This email address is not valid.' });
    const member = await TeamMember.create({
      ownerUid: req.user.uid,
      name: String(name).trim(),
      email: String(email || '').trim(),
      role: String(role || 'Member').trim(),
      dept: String(dept || 'Engineering').trim(),
      hours: Math.max(0, Number(hours) || 0),
      avatar: String(avatar || ''),
    });
    res.status(201).json({ member });
  } catch (error) {
    console.error('Error creating team member:', error);
    res.status(500).json({ error: 'Failed to create team member' });
  }
});

app.patch('/api/team-members/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid member id' });
    const updates = {};
    if (req.body.hours !== undefined) updates.hours = Math.max(0, Number(req.body.hours) || 0);
    if (req.body.name !== undefined) {
      updates.name = String(req.body.name).trim();
      if (!updates.name) return res.status(400).json({ error: 'name is required' });
    }
    if (req.body.email !== undefined) {
      updates.email = String(req.body.email).trim();
      if (updates.email && !isValidEmail(updates.email)) return res.status(400).json({ error: 'This email address is not valid.' });
    }
    if (req.body.role !== undefined) updates.role = String(req.body.role).trim();
    if (req.body.dept !== undefined) updates.dept = String(req.body.dept).trim();
    const member = await TeamMember.findOneAndUpdate(
      { _id: req.params.id, ownerUid: req.user.uid },
      { $set: updates },
      { new: true }
    );
    if (!member) return res.status(404).json({ error: 'Team member not found' });
    res.json({ member });
  } catch (error) {
    console.error('Error updating team member:', error);
    res.status(500).json({ error: 'Failed to update team member' });
  }
});

app.delete('/api/team-members/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid member id' });
    const deleted = await TeamMember.findOneAndDelete({ _id: req.params.id, ownerUid: req.user.uid });
    if (!deleted) return res.status(404).json({ error: 'Team member not found' });
    res.json({ deleted: true });
  } catch (error) {
    console.error('Error deleting team member:', error);
    res.status(500).json({ error: 'Failed to delete team member' });
  }
});

// ==========================================
// CANDIDATE MEET (Jitsi Meet + .ics Invites)
// ==========================================

app.get('/api/interviews', verifyToken, async (req, res) => {
  try {
    const interviews = await Interview.find({ ownerUid: req.user.uid }).sort({ scheduledAt: 1 }).lean();
    res.json({ interviews });
  } catch (error) {
    console.error('Error listing interviews:', error);
    res.status(500).json({ error: 'Failed to list interviews' });
  }
});

/** "Thursday, 24 December 2026 at 15:30 GMT+5:30" in the recruiter's time zone, or in UTC. */
const interviewTime = (date, timeZone) => {
  const format = (zone) => new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', timeZone: zone,
  }).format(date);
  try { return format(timeZone || 'UTC'); } catch { return format('UTC'); }
};

app.post('/api/interviews', verifyToken, async (req, res) => {
  try {
    const { candidateId, candidateName, candidateEmail, role, interviewer, scheduledAt, durationMinutes, sendInvite, timeZone } = req.body;
    if (!candidateName || !scheduledAt) {
      return res.status(400).json({ error: 'candidateName and scheduledAt are required' });
    }
    const parsedDate = new Date(scheduledAt);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: 'Invalid scheduledAt date' });
    }

    const minutes = Number(durationMinutes ?? 45);
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 480) {
      return res.status(400).json({ error: 'An interview is 15 to 480 minutes long.' });
    }
    const candidate = candidateId ? await ownsCandidate(req.user.uid, candidateId) : null;
    if (candidateId && !candidate) return res.status(404).json({ error: 'Candidate not found' });

    const meetingUrl = generateJitsiRoomUrl(candidateName);
    let inviteSent = false;
    // Why there is no invitation, so the page can say what to do about it.
    let inviteProblem = !sendInvite ? null : isValidEmail(candidateEmail || '') ? 'failed' : 'no_email';

    const interview = await Interview.create({
      ownerUid: req.user.uid,
      candidateId: candidateId || null,
      candidateName: String(candidateName).trim(),
      candidateEmail: String(candidateEmail || '').trim(),
      role: String(role || 'Candidate Interview').trim(),
      interviewer: String(interviewer || req.user.email || 'Hiring Manager').trim(),
      scheduledAt: parsedDate,
      durationMinutes: minutes,
      meetingUrl,
      provider: 'jitsi',
      status: 'scheduled',
      inviteSent: false,
    });

    if (sendInvite && candidateEmail && isValidEmail(candidateEmail)) {
      try {
        const icsContent = buildInterviewIcs({
          title: `Interview: ${interview.candidateName} (${interview.role})`,
          description: `Video Room: ${meetingUrl}\nInterviewer: ${interview.interviewer}`,
          location: meetingUrl,
          startDate: parsedDate,
          durationMinutes: interview.durationMinutes,
          organizerEmail: req.user.email,
          attendeeEmail: candidateEmail,
          attendeeName: interview.candidateName,
        });
        const account = await resolveEmailAccount(EmailAccount, req.user.uid, null);
        if (!account) inviteProblem = 'no_account';
        else {
          const transporter = await buildTransporterFromAccount(account);
          const [name, role, when] = [interview.candidateName, interview.role, interviewTime(parsedDate, timeZone)].map(escapeHtml);
          await transporter.sendMail({
            from: account.email,
            to: candidateEmail,
            subject: `Interview Invitation: ${interview.role}`,
            html: `<p>Hi ${name},</p><p>Your interview for <strong>${role}</strong> is scheduled for <strong>${when}</strong>, for ${minutes} minutes.</p><p>Join video room: <a href="${meetingUrl}">${meetingUrl}</a></p>`,
            attachments: [{ filename: 'invite.ics', content: icsContent, contentType: 'text/calendar' }],
          });
          inviteSent = true;
          inviteProblem = null;
          interview.inviteSent = true;
          await interview.save();
        }
      } catch (err) {
        console.warn('Interview invite email skipped:', err.message);
      }
    }

    // Booking is the step from screening to interview.
    let candidateStatus = candidate?.status;
    if (['new', 'screening'].includes(candidateStatus)) {
      const { error } = await supabase.from('candidates').update({ status: 'interview', updated_at: new Date().toISOString() })
        .eq('id', candidate.id).eq('user_id', req.user.uid);
      if (error) console.warn('Candidate status not updated:', error.message);
      else candidateStatus = 'interview';
    }
    res.status(201).json({ interview, inviteSent, inviteProblem, candidateStatus });
  } catch (error) {
    console.error('Error scheduling interview:', error);
    res.status(500).json({ error: 'Failed to schedule interview' });
  }
});

app.patch('/api/interviews/:id', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid interview id' });
    const updates = {};
    if (req.body.status !== undefined) {
      if (!['scheduled', 'completed', 'cancelled'].includes(req.body.status)) {
        return res.status(400).json({ error: 'status must be scheduled, completed or cancelled' });
      }
      updates.status = req.body.status;
    }
    if (req.body.rating !== undefined) updates.rating = req.body.rating;
    if (req.body.notes !== undefined) updates.notes = req.body.notes;
    const interview = await Interview.findOneAndUpdate(
      { _id: req.params.id, ownerUid: req.user.uid },
      { $set: updates },
      { new: true }
    );
    if (!interview) return res.status(404).json({ error: 'Interview not found' });
    res.json({ interview });
  } catch (error) {
    console.error('Error updating interview:', error);
    res.status(500).json({ error: 'Failed to update interview' });
  }
});

app.get('/api/interviews/:id/ics', verifyToken, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid interview id' });
    const interview = await Interview.findOne({ _id: req.params.id, ownerUid: req.user.uid }).lean();
    if (!interview) return res.status(404).json({ error: 'Interview not found' });
    const icsContent = buildInterviewIcs({
      title: `Interview: ${interview.candidateName} (${interview.role})`,
      description: `Video Room: ${interview.meetingUrl}`,
      location: interview.meetingUrl,
      startDate: interview.scheduledAt,
      durationMinutes: interview.durationMinutes,
      organizerEmail: req.user.email,
      attendeeEmail: interview.candidateEmail,
      attendeeName: interview.candidateName,
    });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="interview-${interview._id}.ics"`);
    res.send(icsContent);
  } catch (error) {
    console.error('Error generating .ics:', error);
    res.status(500).json({ error: 'Failed to generate .ics file' });
  }
});

// ==========================================
// OPEN-SOURCE COLLABORATOR NETWORK (@octokit/rest)
// ==========================================

// ==========================================
// RECRUITER ACCESS CODES — end-to-end encrypted candidate applications
// ==========================================
// The recruiter's browser makes an RSA-OAEP key pair and sends only the public
// key. Candidates encrypt in their browser (AES-256-GCM, key wrapped with that
// public key) and upload ciphertext, so the server can store and deliver an
// application but never read it.
const RecruiterCode = require('./models/RecruiterCode');
const RecruiterSubmission = require('./models/RecruiterSubmission');
const recruiterLimiter = publicRateLimit({ windowMs: 60 * 60 * 1000, max: 60 });
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^REC-[A-Z2-9]{10}$/;
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const FORM_FLAGS = ['requestResume', 'requestGithub', 'requestGithubPrivate', 'requestLinkedin', 'requestPortfolio'];

function newRecruiterCode() {
  const bytes = require('crypto').randomBytes(10);
  return 'REC-' + Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

function isRsaPublicJwk(jwk) {
  return jwk && typeof jwk === 'object' && jwk.kty === 'RSA'
    && typeof jwk.n === 'string' && jwk.n.length >= 340 && jwk.n.length <= 1400
    && typeof jwk.e === 'string' && jwk.e.length <= 8
    && jwk.d === undefined && jwk.p === undefined && jwk.q === undefined;
}

function cleanFormConfig(raw) {
  const cfg = {};
  for (const k of FORM_FLAGS) cfg[k] = Boolean(raw && raw[k]);
  cfg.requestGithubPrivate = cfg.requestGithub && cfg.requestGithubPrivate;
  cfg.recruiterNotes = String((raw && raw.recruiterNotes) || '').slice(0, 2000);
  return cfg;
}

function toCodeJson(doc, submissions = 0) {
  return { code: doc.code, formConfig: doc.formConfig, createdAt: doc.createdAt, submissions };
}

// Create a code. The client sends its public key; the server picks the code.
app.post('/api/recruiter/codes', verifyToken, recruiterLimiter, async (req, res) => {
  try {
    const { publicKey, formConfig } = req.body || {};
    if (!isRsaPublicJwk(publicKey)) {
      return res.status(400).json({ error: 'A valid RSA public key (JWK) is required.' });
    }
    const publicKeyJwk = { kty: 'RSA', n: publicKey.n, e: publicKey.e, alg: 'RSA-OAEP-256', ext: true };
    let doc = null;
    for (let i = 0; i < 3 && !doc; i++) {
      try {
        doc = await RecruiterCode.create({ code: newRecruiterCode(), ownerUid: req.user.uid, publicKeyJwk, formConfig: cleanFormConfig(formConfig) });
      } catch (e) {
        if (e.code !== 11000) throw e;
      }
    }
    if (!doc) return res.status(500).json({ error: 'Could not create a code. Please try again.' });
    res.status(201).json({ code: toCodeJson(doc) });
  } catch (error) {
    console.error('Error creating recruiter code:', error);
    res.status(500).json({ error: 'Failed to create code' });
  }
});

// The recruiter's own codes, with how many applications each has.
app.get('/api/recruiter/codes', verifyToken, async (req, res) => {
  try {
    const codes = await RecruiterCode.find({ ownerUid: req.user.uid }).sort({ createdAt: -1 }).lean();
    const counts = await RecruiterSubmission.aggregate([
      { $match: { ownerUid: req.user.uid } },
      { $group: { _id: '$code', n: { $sum: 1 } } },
    ]);
    const byCode = Object.fromEntries(counts.map((c) => [c._id, c.n]));
    res.json({ codes: codes.map((c) => toCodeJson(c, byCode[c.code] || 0)) });
  } catch (error) {
    console.error('Error listing recruiter codes:', error);
    res.status(500).json({ error: 'Failed to load codes' });
  }
});

// What a candidate needs to apply: the form fields and the public key.
app.get('/api/recruiter/codes/:code', verifyToken, recruiterLimiter, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!CODE_RE.test(code)) return res.status(400).json({ error: 'Codes look like REC- followed by 10 letters or digits.' });
    const doc = await RecruiterCode.findOne({ code }).lean();
    if (!doc) return res.status(404).json({ error: 'No recruiter has issued this code.' });
    res.json({ code: doc.code, formConfig: doc.formConfig, publicKey: doc.publicKeyJwk });
  } catch (error) {
    console.error('Error reading recruiter code:', error);
    res.status(500).json({ error: 'Failed to load code' });
  }
});

// Revoke a code: it stops accepting applications and its applications go too.
app.delete('/api/recruiter/codes/:code', verifyToken, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const doc = await RecruiterCode.findOneAndDelete({ code, ownerUid: req.user.uid });
    if (!doc) return res.status(404).json({ error: 'Code not found' });
    const removed = await RecruiterSubmission.deleteMany({ code, ownerUid: req.user.uid });
    res.json({ deleted: true, submissionsDeleted: removed.deletedCount });
  } catch (error) {
    console.error('Error deleting recruiter code:', error);
    res.status(500).json({ error: 'Failed to delete code' });
  }
});

// A candidate delivers an encrypted application. Re-sending replaces it.
app.post('/api/recruiter/codes/:code/submissions', verifyToken, recruiterLimiter, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const { wrappedKey, iv, ciphertext } = req.body || {};
    const ok = (v, min, max) => typeof v === 'string' && v.length >= min && v.length <= max && B64_RE.test(v);
    if (!ok(wrappedKey, 300, 1400) || !ok(iv, 16, 16) || !ok(ciphertext, 24, 90000)) {
      return res.status(400).json({ error: 'The encrypted application is malformed or too large.' });
    }
    const doc = await RecruiterCode.findOne({ code }).lean();
    if (!doc) return res.status(404).json({ error: 'No recruiter has issued this code.' });
    const sub = await RecruiterSubmission.findOneAndUpdate(
      { code, submitterUid: req.user.uid },
      { code, ownerUid: doc.ownerUid, submitterUid: req.user.uid, wrappedKey, iv, ciphertext },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    res.status(201).json({ delivered: true, submittedAt: sub.updatedAt });
  } catch (error) {
    console.error('Error saving recruiter submission:', error);
    res.status(500).json({ error: 'Failed to deliver application' });
  }
});

// Applications delivered to this recruiter (still encrypted).
app.get('/api/recruiter/submissions', verifyToken, async (req, res) => {
  try {
    const subs = await RecruiterSubmission.find({ ownerUid: req.user.uid }).sort({ updatedAt: -1 }).limit(500).lean();
    res.json({
      submissions: subs.map((s) => ({ id: String(s._id), code: s.code, wrappedKey: s.wrappedKey, iv: s.iv, ciphertext: s.ciphertext, submittedAt: s.updatedAt })),
    });
  } catch (error) {
    console.error('Error listing recruiter submissions:', error);
    res.status(500).json({ error: 'Failed to load applications' });
  }
});

app.delete('/api/recruiter/submissions/:id', verifyToken, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Application not found' });
    const doc = await RecruiterSubmission.findOneAndDelete({ _id: req.params.id, ownerUid: req.user.uid });
    if (!doc) return res.status(404).json({ error: 'Application not found' });
    res.json({ deleted: true });
  } catch (error) {
    console.error('Error deleting recruiter submission:', error);
    res.status(500).json({ error: 'Failed to delete application' });
  }
});

app.get('/api/collaborators', async (req, res) => {
  try {
    const collaborators = await Collaborator.find({}).sort({ joinedAt: -1 }).limit(30).lean();
    res.json({ collaborators });
  } catch (error) {
    console.error('Error fetching collaborators:', error);
    res.status(500).json({ error: 'Failed to fetch collaborators' });
  }
});

// Public on purpose: the landing page lets any visitor join the open-source
// contributor wall. Only public GitHub profile data is stored, and each IP
// may add at most 5 profiles per hour to keep the wall spam-free.
app.post('/api/collaborators', publicRateLimit({ windowMs: 60 * 60 * 1000, max: 5 }), async (req, res) => {
  try {
    const raw = String(req.body.username || '').trim().replace(/^@/, '');
    if (!raw || !/^[a-zA-Z0-9-]{1,39}$/.test(raw)) {
      return res.status(400).json({ error: 'Valid GitHub username is required' });
    }
    if (isTestContributor(raw)) {
      return res.status(400).json({ error: "That is GitHub's test account. Enter your own username." });
    }

    const { Octokit } = await import('@octokit/rest');
    const octokit = new Octokit(process.env.GITHUB_TOKEN ? { auth: process.env.GITHUB_TOKEN } : {});
    const { data: ghUser } = await octokit.rest.users.getByUsername({ username: raw });
    const { data: repos } = await octokit.rest.repos.listForUser({
      username: raw,
      sort: 'updated',
      per_page: 10,
    });

    const topLanguages = [...new Set(repos.map((r) => r.language).filter(Boolean))].slice(0, 5);
    const collaborator = await Collaborator.findOneAndUpdate(
      { username: ghUser.login.toLowerCase() },
      {
        username: ghUser.login.toLowerCase(),
        name: ghUser.name || ghUser.login,
        avatarUrl: ghUser.avatar_url,
        profileUrl: ghUser.html_url,
        bio: ghUser.bio || '',
        publicRepos: ghUser.public_repos || 0,
        followers: ghUser.followers || 0,
        topLanguages,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.status(201).json({ collaborator });
  } catch (error) {
    if (error.status === 404) {
      return res.status(404).json({ error: 'GitHub user not found' });
    }
    console.error('Error adding collaborator:', error);
    res.status(500).json({ error: 'Failed to fetch GitHub profile' });
  }
});

// ==========================================
// RECRUITING ANALYSIS & UNIFIED EXPORT CENTER
// ==========================================

app.get('/api/analysis/recruiting', verifyToken, async (req, res) => {
  try {
    const [{ data: candidates, error: cErr }, interviews] = await Promise.all([
      supabase.from('candidates').select('id,name,email,status,created_at,updated_at').eq('user_id', req.user.uid),
      Interview.find({ ownerUid: req.user.uid }).lean(),
    ]);
    if (cErr) throw cErr;

    const list = candidates || [];
    const stages = {
      new: 0,
      needs_contact_review: 0,
      screening: 0,
      interview: 0,
      offer: 0,
      hired: 0,
      rejected: 0,
      withdrawn: 0,
    };
    let totalDays = 0;
    let hiredCount = 0;

    for (const c of list) {
      const st = c.status || 'new';
      if (Object.hasOwn(stages, st)) stages[st] += 1;
      if (st === 'hired') {
        hiredCount += 1;
        const ms = Math.max(0, new Date(c.updated_at || c.created_at).getTime() - new Date(c.created_at).getTime());
        totalDays += ms / 86400000;
      }
    }

    const totalCandidates = list.length;
    const conversionRate = totalCandidates > 0 ? Math.round((hiredCount / totalCandidates) * 100) : 0;
    const avgTimeToHireDays = hiredCount > 0 ? Math.round((totalDays / hiredCount) * 10) / 10 : 0;

    res.json({
      totalCandidates,
      hiredCount,
      conversionRate,
      avgTimeToHireDays,
      scheduledInterviews: interviews.filter((i) => i.status === 'scheduled').length,
      stages,
    });
  } catch (error) {
    console.error('Error computing recruiting analysis:', error);
    res.status(500).json({ error: 'Failed to compute recruiting analysis' });
  }
});

app.get('/api/export', verifyToken, async (req, res) => {
  try {
    const scope = String(req.query.scope || 'meetings').toLowerCase();
    const format = String(req.query.format || 'csv').toLowerCase();

    let rows = [];
    let filename = `ledgerai-${scope}-${new Date().toISOString().slice(0, 10)}`;

    if (scope === 'meetings') {
      const splits = await splitsByMeeting(req.user.uid);
      const { data } = await supabase.from('meetings').select('id,title,ai_project,ai_confidence,duration_minutes,attendees,start_time').eq('user_id', req.user.uid);
      rows = (data || []).map((m) => ({
        Title: m.title,
        Project: splits.get(String(m.id))?.map((p) => `${p.aiProject} ${p.pct}%`).join(' / ') || m.ai_project || 'Unattributed',
        Confidence: m.ai_confidence ?? '',
        DurationMinutes: m.duration_minutes ?? 0,
        Attendees: Array.isArray(m.attendees) ? m.attendees.length : 0,
        // The number LedgerAI tracks: meeting length x attendees (min 1)
        PersonHours: Math.round(computePersonHours(m) * 100) / 100,
        StartTime: m.start_time || '',
      }));
    } else if (scope === 'projects') {
      const [projects, budgets] = await Promise.all([
        Project.find({ ownerUid: req.user.uid }).lean(),
        ProjectBudget.find({ ownerUid: req.user.uid }).lean(),
      ]);
      // Same source as Projects and Time budgets: the ProjectBudget, else none
      const hoursByName = new Map(budgets.map((b) => [b.project, b.monthlyCap]));
      rows = projects.map((p) => ({
        Code: p.code,
        Name: p.name,
        Lead: p.lead,
        MonthlyHoursBudget: hoursByName.get(p.name) ?? 0,
        Status: p.status,
      }));
    } else if (scope === 'candidates') {
      const { data } = await supabase.from('candidates').select('name,email,github,status,created_at').eq('user_id', req.user.uid);
      rows = (data || []).map((c) => ({
        Name: c.name || '',
        Email: c.email || '',
        GitHub: c.github || '',
        Status: c.status || 'new',
        CreatedAt: c.created_at || '',
      }));
    } else if (scope === 'team') {
      const members = await TeamMember.find({ ownerUid: req.user.uid }).lean();
      const { measured } = measureTeam(members, await meetingsHeld(req.user.uid));
      rows = members.map((m) => ({
        Name: m.name,
        Email: m.email || '',
        Role: m.role,
        Department: m.dept,
        MeasuredHours: measured.get(String(m._id))?.hours ?? '',
        HoursEnteredByHand: m.hours,
      }));
    } else {
      return res.status(400).json({ error: 'Invalid export scope' });
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.json"`);
      return res.send(JSON.stringify({ scope, count: rows.length, rows }, null, 2));
    }

    if (format === 'pdf') {
      const PDFDocument = require('pdfkit');
      const doc = new PDFDocument({ margin: 40 });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
      doc.pipe(res);
      doc.fontSize(18).text(`LedgerAI Export — ${scope.toUpperCase()}`);
      doc.moveDown(0.5);
      doc.fontSize(10).text(`Generated: ${new Date().toISOString()} | Records: ${rows.length}`);
      doc.moveDown();
      rows.slice(0, 100).forEach((r, i) => {
        doc.fontSize(9).text(`${i + 1}. ${Object.entries(r).map(([k, v]) => `${k}: ${v}`).join(' | ')}`);
      });
      doc.end();
      return;
    }

    // Default CSV
    const headers = rows.length > 0 ? Object.keys(rows[0]) : ['Info'];
    const csvLines = [headers.join(',')];
    if (rows.length === 0) {
      csvLines.push('"No records available"');
    } else {
      for (const r of rows) {
        csvLines.push(headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','));
      }
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    res.send(csvLines.join('\n'));
  } catch (error) {
    console.error('Error generating export:', error);
    res.status(500).json({ error: 'Failed to generate export' });
  }
});

// Central error handler — maps multer upload errors (fileFilter rejections,
// size limits) to JSON 400s instead of Express's default HTML stack page.
app.use((err, req, res, next) => {
  if (!err) return next();
  // Send the message as both `error` and `detail`: the Knowledge Base page
  // reads `detail`, the other upload screens read `error`.
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = 'File too large. Maximum size is 5MB.';
    return res.status(400).json({ error: message, detail: message });
  }
  if (/invalid file type/i.test(err.message || '')) {
    return res.status(400).json({ error: err.message, detail: err.message });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'This is too large to save. Split it into smaller parts and try again.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request was not valid JSON.' });
  }
  // The CORS origin check rejects other websites; that is a client error.
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  return next(err);
});

if (require.main === module) {
  app.listen(PORT, "0.0.0.0", async () => {
    await mongoConnectPromise;
    await runStartupChecks();
    if (mongoose.connection.readyState === 1) {
      try {
        await require('./utils/emailCampaignFlow').recoverInterruptedCampaigns();
        await getAgenda();
        await require('./utils/emailCampaignFlow').requeueWaitingCampaigns();
        emailWorkerReconciled = true;
      } catch (err) { console.error('Email worker initialization failed:', err); }
    }
    console.log(`🚀 Server running on port ${PORT} (bound to 0.0.0.0)`);
  });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down...');
  await stopAgenda();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down...');
  await stopAgenda();
  process.exit(0);
});

module.exports = app;

