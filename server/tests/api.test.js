/**
 * Main API Tests — Drafts, Forms, Submissions, Spreadsheets, Meetings, Alerts
 * Uses MongoDB Memory Server for Mongoose models and mocks Supabase
 */
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

// Mock supabase client
const mockSupabaseQuery = {
  data: null,
  error: null,
  count: null,
};

// Create a thenable chain that resolves to mockSupabaseQuery when awaited
function createChain() {
  const chain = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    upsert: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    lte: jest.fn().mockReturnThis(),
    gt: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    lt: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue(mockSupabaseQuery),
    maybeSingle: jest.fn().mockResolvedValue(mockSupabaseQuery),
    count: jest.fn().mockReturnThis(),
    // Make the chain thenable so `await chain` resolves to mockSupabaseQuery
    then: (resolve, reject) => Promise.resolve(mockSupabaseQuery).then(resolve, reject),
  };
  return chain;
}

const mockSupabase = {
  from: jest.fn(() => createChain()),
  rpc: jest.fn().mockResolvedValue({ data: [{ saved_submission_id: 'test', saved_candidate_id: null }], error: null }),
};

// The SMTP host is resolved before connecting; tests have no real DNS.
jest.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '142.250.102.108', family: 4 }] }));
jest.mock('../supabaseClient', () => mockSupabase);

const mockCloudinaryUpload = jest.fn((options, done) => {
  const { PassThrough } = require('stream');
  const stream = new PassThrough();
  stream.on('finish', () => done(null, {
    secure_url: 'https://res.cloudinary.com/test/image/upload/v2/avatars/test-user-uid.webp',
    public_id: options.public_id,
    version: 2,
  }));
  return stream;
});
jest.mock('cloudinary', () => ({
  v2: { config: jest.fn(), uploader: { upload_stream: mockCloudinaryUpload } },
}));

// Mock auth middleware to bypass JWT verification
jest.mock('../middleware/auth', () =>
  jest.fn((req, res, next) => {
    req.user = { uid: req.headers['x-test-uid'] || 'test-user-uid', email: 'test@leddger.ai' };
    next();
  })
);

// Mock scheduler
jest.mock('../scheduler', () => ({
  scheduleCampaign: jest.fn(() => Promise.resolve()),
  cancelScheduledCampaign: jest.fn(() => Promise.resolve()),
  stopAgenda: jest.fn(() => Promise.resolve()),
  scheduleDraftActivation: jest.fn(() => Promise.resolve()),
  cancelDraftActivation: jest.fn(() => Promise.resolve()),
}));

// Mock emailService
jest.mock('../utils/emailService', () => ({
  sendFormSubmissionEmail: jest.fn(() => Promise.resolve()),
  buildSubmissionEmailHtml: jest.fn((formTitle) => `<p>${formTitle}</p>`),
}));

// Mock startupCheck
jest.mock('../startupCheck', () => ({
  runStartupChecks: jest.fn(() => Promise.resolve([])),
}));

// Mock nodemailer — used by buildTransporterFromAccount() when a form-owner's
// EmailAccount is found (issue #18: form submission notifications)
const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'test' });
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({
    sendMail: (...args) => mockSendMail(...args),
  })),
}));

let mongoServer;
let app;
let contributorsAfterStart;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  await mongoose.connect(mongoUri);

  const Collaborator = require('../models/Collaborator');
  await Collaborator.create(['octocat', 'a-real-person'].map((username) => ({
    username, avatarUrl: 'https://example.com/a.png', profileUrl: `https://example.com/${username}`,
  })));

  // Load the app after mocks are set up, on this test's own database
  process.env.MONGODB_URI = mongoUri;
  app = require('../index.js');
  // Wait for mongoose connection promise in index.js
  await new Promise(resolve => setTimeout(resolve, 500));
  // The clean-up runs in the background: wait for its result, not for a fixed time.
  for (let i = 0; i < 100 && await Collaborator.exists({ username: 'octocat' }); i += 1) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  contributorsAfterStart = (await Collaborator.find({}).lean()).map((c) => c.username);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  // Clear all MongoDB collections
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
  // Reset supabase mock
  jest.clearAllMocks();
  mockSupabaseQuery.data = null;
  mockSupabaseQuery.error = null;
  mockSupabaseQuery.count = null;
});

// Helper: create a spreadsheet
const Spreadsheet = require('../models/Spreadsheet');
const EmailDraft = require('../models/EmailDraft');
const EmailConfig = require('../models/EmailConfig');
const _EmailCampaign = require('../models/EmailCampaign'); // registers the model for cleanup
const EmailAccount = require('../models/EmailAccount');
const { encrypt } = require('../utils/crypto');

const createSpreadsheet = async (ownerUid = 'test-user-uid', name = 'Test Sheet', sheets = []) => {
  return Spreadsheet.create({ ownerUid, name, sheets });
};

const _createEmailDraft = async (ownerUid = 'test-user-uid', overrides = {}) => {
  return EmailDraft.create({
    ownerUid,
    subject: 'Test Subject',
    bodyHtml: '<p>Hello {{name}}</p>',
    variables: [{ id: 'name', label: 'Name' }],
    dataSourceType: 'none',
    ...overrides,
  });
};

const _createEmailConfig = async (ownerUid = 'test-user-uid', overrides = {}) => {
  return EmailConfig.create({
    ownerUid,
    email: 'test@gmail.com',
    authMethod: 'app_password',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    appPassword: 'testpassword',
    ...overrides,
  });
};

const createEmailAccount = async (ownerUid = 'test-user-uid', overrides = {}) => {
  return EmailAccount.create({
    ownerUid,
    email: 'recruiter@gmail.com',
    label: 'Primary',
    authMethod: 'app_password',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    appPassword: encrypt('app-password-secret'),
    isDefault: true,
    isActive: true,
    ...overrides,
  });
};

// ==========================================
// DRAFTS ENDPOINTS
// ==========================================

describe('Drafts API', () => {
  describe('POST /api/drafts', () => {
    test('D1: creates a draft successfully', async () => {
      mockSupabaseQuery.data = {
        draft_id: 'uuid-123',
        user_id: 'test-user-uid',
        title: 'Test Draft',
        config: { fields: ['name'] },
        template_type: 'student',
        status: 'draft',
        expires_at: null,
        created_at: new Date().toISOString(),
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .post('/api/drafts')
        .set('x-test-uid', 'test-user-uid')
        .send({ title: 'Test Draft', config: { fields: ['name'] }, templateType: 'student' });

      expect(res.status).toBe(200);
      expect(res.body.draftId).toBe('uuid-123');
    });

    test('D2: returns 500 on Supabase error', async () => {
      mockSupabaseQuery.data = null;
      mockSupabaseQuery.error = { message: 'DB error' };

      const res = await request(app)
        .post('/api/drafts')
        .set('x-test-uid', 'test-user-uid')
        .send({ title: 'Test Draft', config: {} });

      expect(res.status).toBe(500);
    });
  });

  describe('GET /api/drafts', () => {
    test('D3: fetches all drafts for user', async () => {
      mockSupabaseQuery.data = [
        { draft_id: 'd1', user_id: 'test-user-uid', title: 'Draft 1', config: {}, template_type: 'student', status: 'draft', expires_at: null, created_at: new Date().toISOString() },
        { draft_id: 'd2', user_id: 'test-user-uid', title: 'Draft 2', config: {}, template_type: 'employee', status: 'active', expires_at: null, created_at: new Date().toISOString() },
      ];
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/drafts')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.drafts).toHaveLength(2);
      expect(res.body.drafts[0].draftId).toBe('d1');
      expect(res.body.drafts[1].templateType).toBe('employee');
    });

    test('D3b: includes goesLiveAt so a scheduled draft shows its go-live time', async () => {
      mockSupabaseQuery.data = [
        { draft_id: 'd3', user_id: 'test-user-uid', title: 'Scheduled', config: {}, template_type: 'student', status: 'scheduled',
          goes_live_at: '2026-12-22T03:30:00+00:00', expires_at: '2026-12-28T01:30:00+00:00', created_at: new Date().toISOString() },
        { draft_id: 'd4', user_id: 'test-user-uid', title: 'Plain', config: {}, template_type: 'student', status: 'draft',
          expires_at: null, created_at: new Date().toISOString() },
      ];
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/drafts')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.drafts[0].goesLiveAt).toBe('2026-12-22T03:30:00+00:00');
      expect(res.body.drafts[1].goesLiveAt).toBeNull();
    });

    test('D4: returns empty array when no drafts', async () => {
      mockSupabaseQuery.data = [];
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/drafts')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.drafts).toEqual([]);
    });
  });

  describe('DELETE /api/drafts/:draftId', () => {
    test('D5: deletes draft successfully', async () => {
      mockSupabaseQuery.data = null;
      mockSupabaseQuery.error = null;
      mockSupabaseQuery.count = 1;

      const res = await request(app)
        .delete('/api/drafts/draft-123')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.message).toContain('deleted');
    });

    test('D6: returns 404 when draft not found', async () => {
      mockSupabaseQuery.data = null;
      mockSupabaseQuery.error = null;
      mockSupabaseQuery.count = 0;

      // Override the thenable to return count=0
      const chain = createChain();
      chain.then = (resolve, reject) => Promise.resolve({ data: null, error: null, count: 0 }).then(resolve, reject);
      mockSupabase.from.mockReturnValueOnce(chain);

      const res = await request(app)
        .delete('/api/drafts/nonexistent')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/drafts/:draftId', () => {
    const TemplateData = require('../models/TemplateData');
    const VALID_UUID = '123e4567-e89b-42d3-a456-426614174000';
    const baseDraft = {
      draft_id: VALID_UUID,
      user_id: 'test-user-uid',
      title: 'Editable Draft',
      config: { toggles: { fullName: true } },
      template_type: 'student',
      status: 'draft',
      expires_at: null,
      created_at: new Date().toISOString(),
    };

    test('D40: updates draft config and syncs MongoDB mirror', async () => {
      mockSupabaseQuery.data = { ...baseDraft };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .patch(`/api/drafts/${VALID_UUID}`)
        .set('x-test-uid', 'test-user-uid')
        .send({ title: 'Renamed Draft', config: { toggles: { fullName: false } } });

      expect(res.status).toBe(200);
      expect(res.body.draftId).toBe(VALID_UUID);
      expect(res.body.message).toContain('updated');

      // MongoDB mirror synced by UUID (no duplicate rows)
      const mirror = await TemplateData.findOne({ draftId: VALID_UUID }).lean();
      expect(mirror).toBeTruthy();
      expect(mirror.config.toggles.fullName).toBe(false);
      const count = await TemplateData.countDocuments({ draftId: VALID_UUID });
      expect(count).toBe(1);
    });

    test('D41: returns 404 when draft not found', async () => {
      mockSupabaseQuery.data = null;
      mockSupabaseQuery.error = { message: 'not found' };

      const res = await request(app)
        .patch(`/api/drafts/${VALID_UUID}`)
        .set('x-test-uid', 'test-user-uid')
        .send({ title: 'Nope' });

      expect(res.status).toBe(404);
    });

    test('D42: returns 400 when draft is not in draft status', async () => {
      mockSupabaseQuery.data = { ...baseDraft, status: 'active' };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .patch(`/api/drafts/${VALID_UUID}`)
        .set('x-test-uid', 'test-user-uid')
        .send({ title: 'Locked' });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/draft status/);
    });

    test('D43: returns 400 when body has nothing to update', async () => {
      const res = await request(app)
        .patch(`/api/drafts/${VALID_UUID}`)
        .set('x-test-uid', 'test-user-uid')
        .send({});

      expect(res.status).toBe(400);
    });

    test('D44: returns 400 on invalid UUID format', async () => {
      const res = await request(app)
        .patch('/api/drafts/not-a-uuid')
        .set('x-test-uid', 'test-user-uid')
        .send({ title: 'Bad' });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Invalid draft ID/);
    });

    test('D45: strips script tags from customCSS before persisting', async () => {
      const fetchChain = createChain();
      fetchChain.single.mockResolvedValueOnce({ data: { ...baseDraft }, error: null });
      let captured = null;
      const updateChain = createChain();
      updateChain.update.mockImplementation((obj) => { captured = obj; return updateChain; });
      updateChain.single.mockResolvedValueOnce({ data: { ...baseDraft }, error: null });
      mockSupabase.from.mockReturnValueOnce(fetchChain).mockReturnValueOnce(updateChain);

      const res = await request(app)
        .patch(`/api/drafts/${VALID_UUID}`)
        .set('x-test-uid', 'test-user-uid')
        .send({ config: { settings: { customCSS: '.a{color:red}<script>alert(1)</script>' } } });

      expect(res.status).toBe(200);
      expect(captured.config.settings.customCSS).toBe('.a{color:red}');
      expect(captured.config.settings.customCSS).not.toMatch(/script/i);
    });
  });

  describe('PUT /api/drafts/:draftId/activate', () => {
    test('D7: activates draft with full response object', async () => {
      const futureDate = new Date(Date.now() + 86400000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'draft-1',
        user_id: 'test-user-uid',
        title: 'My Draft',
        config: { fields: ['email'] },
        template_type: 'student',
        status: 'active',
        expires_at: futureDate,
        created_at: new Date().toISOString(),
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .put('/api/drafts/draft-1/activate')
        .set('x-test-uid', 'test-user-uid')
        .send({ expiresAt: futureDate });

      expect(res.status).toBe(200);
      expect(res.body.draft).toBeDefined();
      expect(res.body.draft.draftId).toBe('draft-1');
      expect(res.body.draft.config).toBeDefined();
      expect(res.body.draft.templateType).toBe('student');
      expect(res.body.draft.status).toBe('active');
      expect(res.body.draft.expiresAt).toBe(futureDate);
      expect(res.body.draft.createdAt).toBeDefined();
    });

    test('D8: returns 400 when expiresAt is missing', async () => {
      const res = await request(app)
        .put('/api/drafts/draft-1/activate')
        .set('x-test-uid', 'test-user-uid')
        .send({});

      expect(res.status).toBe(400);
    });

    test('D8b: refuses an expiry that has already passed or is not a date', async () => {
      for (const expiresAt of [new Date(Date.now() - 60000).toISOString(), 'soon']) {
        const res = await request(app)
          .put('/api/drafts/draft-1/activate')
          .set('x-test-uid', 'test-user-uid')
          .send({ expiresAt });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/future/);
      }
    });

    test('D9: returns 404 when draft not found', async () => {
      mockSupabaseQuery.data = null;
      mockSupabaseQuery.error = { message: 'Not found' };

      const res = await request(app)
        .put('/api/drafts/nonexistent/activate')
        .set('x-test-uid', 'test-user-uid')
        .send({ expiresAt: new Date(Date.now() + 86400000).toISOString() });

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/drafts/:draftId/schedule', () => {
    test('D10: schedules draft with valid future dates', async () => {
      const goesLive = new Date(Date.now() + 3600000).toISOString();
      const expires = new Date(Date.now() + 7200000).toISOString();

      mockSupabaseQuery.data = {
        draft_id: 'draft-1',
        user_id: 'test-user-uid',
        title: 'Scheduled Draft',
        config: {},
        template_type: 'student',
        status: 'scheduled',
        goes_live_at: goesLive,
        expires_at: expires,
        created_at: new Date().toISOString(),
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .put('/api/drafts/draft-1/schedule')
        .set('x-test-uid', 'test-user-uid')
        .send({ goesLiveAt: goesLive, expiresAt: expires });

      expect(res.status).toBe(200);
      expect(res.body.draft.status).toBe('scheduled');
      expect(res.body.draft.goesLiveAt).toBe(goesLive);
    });

    test('D10a: restores the draft when Agenda cannot schedule activation', async () => {
      const goesLive = new Date(Date.now() + 3600000).toISOString();
      const expires = new Date(Date.now() + 7200000).toISOString();
      const draft = { draft_id: 'draft-1', user_id: 'test-user-uid', status: 'draft', goes_live_at: null, expires_at: null };
      const updated = { ...draft, status: 'scheduled', goes_live_at: goesLive, expires_at: expires };
      const find = createChain();
      find.single.mockResolvedValueOnce({ data: draft, error: null });
      const save = createChain();
      save.single.mockResolvedValueOnce({ data: updated, error: null });
      const rollback = createChain();
      mockSupabase.from.mockReturnValueOnce(find).mockReturnValueOnce(save).mockReturnValueOnce(rollback);
      require('../scheduler').scheduleDraftActivation.mockRejectedValueOnce(new Error('Agenda unavailable'));

      const res = await request(app).put('/api/drafts/draft-1/schedule')
        .set('x-test-uid', 'test-user-uid').send({ goesLiveAt: goesLive, expiresAt: expires });
      expect(res.status).toBe(503);
      expect(rollback.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'draft', goes_live_at: null }));
      expect(rollback.eq).toHaveBeenCalledWith('goes_live_at', goesLive);
    });

    test('D11: rejects missing goesLiveAt', async () => {
      const res = await request(app)
        .put('/api/drafts/draft-1/schedule')
        .set('x-test-uid', 'test-user-uid')
        .send({ expiresAt: new Date().toISOString() });

      expect(res.status).toBe(400);
    });

    test('D12: rejects past goesLiveAt', async () => {
      const pastDate = new Date(Date.now() - 3600000).toISOString();
      const futureDate = new Date(Date.now() + 3600000).toISOString();

      const res = await request(app)
        .put('/api/drafts/draft-1/schedule')
        .set('x-test-uid', 'test-user-uid')
        .send({ goesLiveAt: pastDate, expiresAt: futureDate });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('future');
    });

    test('D13: rejects expiresAt before goesLiveAt', async () => {
      const goesLive = new Date(Date.now() + 7200000).toISOString();
      const expires = new Date(Date.now() + 3600000).toISOString();

      const res = await request(app)
        .put('/api/drafts/draft-1/schedule')
        .set('x-test-uid', 'test-user-uid')
        .send({ goesLiveAt: goesLive, expiresAt: expires });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('after');
    });
  });

  describe('DELETE /api/drafts/:draftId/schedule', () => {
    test('D14: cancels scheduled draft', async () => {
      const scheduledDraft = { draft_id: 'draft-1', user_id: 'test-user-uid', title: 'Draft', config: {}, template_type: 'student', status: 'scheduled', goes_live_at: null, expires_at: null, created_at: new Date().toISOString() };
      const cancelledDraft = { ...scheduledDraft, status: 'draft' };

      // First .single() call: find draft (status=scheduled)
      // Conditional update result
      const chain1 = createChain();
      chain1.single.mockResolvedValueOnce({ data: scheduledDraft, error: null });
      const chain2 = createChain();
      chain2.maybeSingle.mockResolvedValueOnce({ data: cancelledDraft, error: null });

      mockSupabase.from.mockReturnValueOnce(chain1).mockReturnValueOnce(chain2);

      const res = await request(app)
        .delete('/api/drafts/draft-1/schedule')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.message).toContain('cancelled');
    });

    test('D15: rejects cancel when draft not scheduled', async () => {
      mockSupabaseQuery.data = { draft_id: 'draft-1', user_id: 'test-user-uid', status: 'draft' };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .delete('/api/drafts/draft-1/schedule')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(400);
    });

    test('D16: cancellation loses a concurrent activation claim', async () => {
      const chain1 = createChain();
      chain1.single.mockResolvedValueOnce({ data: { draft_id: 'draft-1', user_id: 'test-user-uid', status: 'scheduled' }, error: null });
      const chain2 = createChain();
      chain2.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
      mockSupabase.from.mockReturnValueOnce(chain1).mockReturnValueOnce(chain2);

      const res = await request(app).delete('/api/drafts/draft-1/schedule').set('x-test-uid', 'test-user-uid');
      expect(res.status).toBe(409);
      expect(require('../scheduler').cancelDraftActivation).not.toHaveBeenCalled();
      expect(chain2.eq).toHaveBeenCalledWith('status', 'scheduled');
    });
  });
});

// ==========================================
// FORMS & SUBMISSIONS
// ==========================================

describe('Forms & Submissions API', () => {
  describe('GET /api/forms/:draftId', () => {
    test('F1: returns 404 for nonexistent form', async () => {
      mockSupabaseQuery.data = null;
      mockSupabaseQuery.error = { message: 'Not found' };

      const res = await request(app).get('/api/forms/nonexistent');

      expect(res.status).toBe(404);
    });

    test('F2: returns 403 for draft not yet active', async () => {
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        title: 'Test Form',
        config: {},
        status: 'draft',
        expires_at: null,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app).get('/api/forms/d1');

      expect(res.status).toBe(403);
      expect(res.body.error).toContain('not yet active');
    });

    test('F3: returns 403 for scheduled form before go-live time', async () => {
      const futureDate = new Date(Date.now() + 3600000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        title: 'Scheduled Form',
        config: {},
        status: 'scheduled',
        goes_live_at: futureDate,
        expires_at: new Date(Date.now() + 7200000).toISOString(),
      };
      mockSupabaseQuery.error = null;

      const res = await request(app).get('/api/forms/d1');

      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ reason: 'early', opensAt: futureDate }); // shown in the visitor's own time zone
    });

    test('F4: auto-activates scheduled form when go-live time has arrived', async () => {
      const pastDate = new Date(Date.now() - 3600000).toISOString();
      const futureExpiry = new Date(Date.now() + 3600000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        title: 'Auto Activate Form',
        config: { fields: ['name'] },
        status: 'scheduled',
        goes_live_at: pastDate,
        expires_at: futureExpiry,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app).get('/api/forms/d1');

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Auto Activate Form');
    });

    test('F5: returns 410 for expired form', async () => {
      const pastExpiry = new Date(Date.now() - 3600000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        title: 'Expired Form',
        config: {},
        status: 'active',
        expires_at: pastExpiry,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app).get('/api/forms/d1');

      expect(res.status).toBe(410);
      expect(res.body.error).toContain('expired');
    });

    test('F6: returns form config for active form', async () => {
      const futureExpiry = new Date(Date.now() + 86400000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        title: 'Active Form',
        config: { fields: ['name', 'email'] },
        status: 'active',
        expires_at: futureExpiry,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app).get('/api/forms/d1');

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Active Form');
      expect(res.body.config).toBeDefined();
    });

    test('returns template type for published applications', async () => {
      mockSupabaseQuery.data = { draft_id: 'd1', title: 'Application', template_type: 'student',
        config: { toggles: { fullName: true } }, status: 'active',
        expires_at: new Date(Date.now() + 86400000).toISOString() };
      const res = await request(app).get('/api/forms/d1');
      expect(res.status).toBe(200);
      expect(res.body.templateType).toBe('student');
    });
  });

  describe('POST /api/forms/:draftId/submit', () => {
    test('F7a: rejects a draft and a form scheduled for the future', async () => {
      for (const status of ['draft', 'scheduled']) {
        mockSupabaseQuery.data = {
          draft_id: 'd1', status, user_id: 'test-user-uid',
          goes_live_at: new Date(Date.now() + 3600000).toISOString(),
          expires_at: new Date(Date.now() + 7200000).toISOString(),
        };
        const res = await request(app).post('/api/forms/d1/submit').send({ submittedData: { name: 'John' } });
        expect(res.status).toBe(403);
      }
      expect(mockSupabase.from).not.toHaveBeenCalledWith('form_submissions');
    });
    test('F7: submits form successfully', async () => {
      const futureExpiry = new Date(Date.now() + 86400000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        user_id: 'test-user-uid',
        title: 'Active Form',
        status: 'active',
        expires_at: futureExpiry,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .post('/api/forms/d1/submit')
        .send({ submittedData: { name: 'John', email: 'john@test.com' } });

      expect(res.status).toBe(200);
      expect(res.body.message).toContain('submitted');
    });

    test('student application links a normalized candidate in the atomic RPC', async () => {
      mockSupabaseQuery.data = { draft_id: 'd1', user_id: 'test-user-uid', title: 'Application',
        template_type: 'student', config: { toggles: { fullName: true, collegeEmail: true } },
        status: 'active', expires_at: new Date(Date.now() + 86400000).toISOString() };
      const res = await request(app).post('/api/forms/d1/submit').send({
        submittedData: { fullName: ' Ava ', collegeEmail: ' Ava@Example.COM ' },
      });
      expect(res.status).toBe(200);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('record_form_submission',
        expect.objectContaining({ p_is_application: true, p_name: 'Ava', p_email: 'ava@example.com' }));
    });

    test('rejects invalid configured fields before storage', async () => {
      mockSupabaseQuery.data = { draft_id: 'd1', user_id: 'test-user-uid', title: 'Application',
        template_type: 'student', config: { blocks: [{ uuid: 'fld-collegeEmail', type: 'email',
          payload: { label: 'Email', isRequired: true } }] }, status: 'active',
        expires_at: new Date(Date.now() + 86400000).toISOString() };
      const res = await request(app).post('/api/forms/d1/submit').send({ submittedData: {} });
      expect(res.status).toBe(400);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    test('F8: rejects submission for expired form', async () => {
      const pastExpiry = new Date(Date.now() - 3600000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        title: 'Expired',
        status: 'expired',
        expires_at: pastExpiry,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .post('/api/forms/d1/submit')
        .send({ submittedData: { name: 'John' } });

      expect(res.status).toBe(410);
    });

    test('F9: returns 404 for nonexistent form submission', async () => {
      mockSupabaseQuery.data = null;
      mockSupabaseQuery.error = { message: 'Not found' };

      const res = await request(app)
        .post('/api/forms/nonexistent/submit')
        .send({ submittedData: {} });

      expect(res.status).toBe(404);
    });

    test('F10: sends notification via the form owner\'s EmailAccount when one exists (issue #18)', async () => {
      await createEmailAccount('test-user-uid');
      const futureExpiry = new Date(Date.now() + 86400000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        user_id: 'test-user-uid',
        title: 'Active Form',
        status: 'active',
        expires_at: futureExpiry,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .post('/api/forms/d1/submit')
        .send({ submittedData: { name: 'John' } });

      expect(res.status).toBe(200);

      // Email send is fire-and-forget (not awaited by the endpoint) — flush microtasks
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({ from: 'recruiter@gmail.com', to: 'recruiter@gmail.com' })
      );
      const { sendFormSubmissionEmail } = require('../utils/emailService');
      expect(sendFormSubmissionEmail).not.toHaveBeenCalled();
    });

    test('F12: returns 400 when submittedData is missing or not an object', async () => {
      for (const body of [{}, { submittedData: null }, { submittedData: 'nope' }, { submittedData: [1, 2] }]) {
        const res = await request(app)
          .post('/api/forms/d1/submit')
          .send(body);
        expect(res.status).toBe(400);
      }
    });

    test('F13: returns 400 when submission has too many fields', async () => {
      const big = {};
      for (let i = 0; i < 201; i++) big[`f${i}`] = 'x';
      const res = await request(app)
        .post('/api/forms/d1/submit')
        .send({ submittedData: big });

      expect(res.status).toBe(400);
    });

    test('F11: falls back to legacy sendFormSubmissionEmail path when the form owner has no EmailAccount (issue #18)', async () => {
      const futureExpiry = new Date(Date.now() + 86400000).toISOString();
      mockSupabaseQuery.data = {
        draft_id: 'd1',
        user_id: 'test-user-uid',
        title: 'Active Form',
        status: 'active',
        expires_at: futureExpiry,
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .post('/api/forms/d1/submit')
        .send({ submittedData: { name: 'John' } });

      expect(res.status).toBe(200);

      const { sendFormSubmissionEmail } = require('../utils/emailService');
      expect(sendFormSubmissionEmail).toHaveBeenCalledWith('Active Form', { name: 'John' });
      expect(mockSendMail).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/submissions', () => {
    test('F10: fetches all submissions for user', async () => {
      mockSupabaseQuery.data = [
        { submission_id: 's1', draft_id: 'd1', title: 'Form 1', submitted_data: { name: 'John' }, submitted_at: new Date().toISOString() },
        { submission_id: 's2', draft_id: 'd2', title: 'Form 2', submitted_data: { name: 'Jane' }, submitted_at: new Date().toISOString() },
      ];
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/submissions')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.submissions).toHaveLength(2);
      expect(res.body.submissions[0].submissionId).toBe('s1');
      expect(res.body.submissions[0].submittedData).toEqual({ name: 'John' });
    });

    test('F11: returns empty when no submissions', async () => {
      mockSupabaseQuery.data = [];
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/submissions')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.submissions).toEqual([]);
    });
  });

  describe('GET /api/submissions/:draftId', () => {
    test('F12: fetches submissions for specific draft', async () => {
      mockSupabaseQuery.data = [
        { submission_id: 's1', draft_id: 'd1', title: 'Form 1', submitted_data: { name: 'John' }, submitted_at: new Date().toISOString() },
      ];
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/submissions/d1')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.submissions).toHaveLength(1);
      expect(res.body.submissions[0].draftId).toBe('d1');
    });
  });
});

// ==========================================
// CANDIDATE WORKSPACE
describe('Candidate API', () => {
  const id = '9da2d7ca-a51c-4459-a1e2-232c6e0e4936';

  test('list is scoped to authenticated owner', async () => {
    mockSupabaseQuery.data = [];
    const res = await request(app).get('/api/candidates').set('x-test-uid', 'owner-a');
    expect(res.status).toBe(200);
    const chain = mockSupabase.from.mock.results.find(result => result.value)?.value;
    expect(chain.eq).toHaveBeenCalledWith('user_id', 'owner-a');
  });

  test('rejects invalid status without writing', async () => {
    const res = await request(app).patch(`/api/candidates/${id}`)
      .set('x-test-uid', 'owner-a').send({ status: 'anything' });
    expect(res.status).toBe(400);
    expect(mockSupabase.from).not.toHaveBeenCalledWith('candidates');
  });

  test('returns 404 when candidate does not belong to owner', async () => {
    mockSupabaseQuery.data = null;
    const res = await request(app).get(`/api/candidates/${id}`).set('x-test-uid', 'owner-b');
    expect(res.status).toBe(404);
    const chain = mockSupabase.from.mock.results.find(result => result.value)?.value;
    expect(chain.eq).toHaveBeenCalledWith('user_id', 'owner-b');
  });
});

// PROFILE (issue #24: timezone persistence)
// ==========================================

describe('Profile API', () => {
  describe('GET /api/user/profile', () => {
    test('P1: returns the stored timezone', async () => {
      mockSupabaseQuery.data = {
        id: 'test-user-uid',
        email: 'test@leddger.ai',
        display_name: 'Test User',
        avatar_url: null,
        timezone: 'Asia/Kolkata',
        departments: [],
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/user/profile')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.timezone).toBe('Asia/Kolkata');
    });

    test('P2: returns null timezone when never set', async () => {
      mockSupabaseQuery.data = {
        id: 'test-user-uid',
        email: 'test@leddger.ai',
        display_name: '',
        avatar_url: null,
        timezone: null,
        departments: [],
      };
      mockSupabaseQuery.error = null;

      const res = await request(app)
        .get('/api/user/profile')
        .set('x-test-uid', 'test-user-uid');

      expect(res.status).toBe(200);
      expect(res.body.timezone).toBeNull();
    });
  });

  describe('PUT /api/user/profile', () => {
    test('P3: persists timezone — sends it in the Supabase update() call and returns it', async () => {
      const chain = createChain();
      mockSupabaseQuery.data = {
        id: 'test-user-uid',
        email: 'test@leddger.ai',
        display_name: 'Test User',
        avatar_url: null,
        timezone: 'Europe/London',
        departments: [],
      };
      mockSupabaseQuery.error = null;
      mockSupabase.from.mockReturnValueOnce(chain);

      const res = await request(app)
        .put('/api/user/profile')
        .set('x-test-uid', 'test-user-uid')
        .send({ display_name: 'Test User', timezone: 'Europe/London' });

      expect(res.status).toBe(200);
      expect(res.body.timezone).toBe('Europe/London');
      expect(chain.update).toHaveBeenCalledWith(
        expect.objectContaining({ display_name: 'Test User', timezone: 'Europe/London' })
      );
    });

    test('P5: rejects non-https avatar_url values', async () => {
      for (const bad of ['javascript:alert(1)', 'http://evil.test/x.png', 'not a url', 'https://ok.test/x.png" onerror="1']) {
        const res = await request(app)
          .put('/api/user/profile')
          .set('x-test-uid', 'test-user-uid')
          .send({ avatar_url: bad });

        expect(res.status).toBe(400);
      }
    });

    test('P4: omitting timezone from the request does not touch it in the update payload', async () => {
      const chain = createChain();
      mockSupabaseQuery.data = {
        id: 'test-user-uid',
        email: 'test@leddger.ai',
        display_name: 'Test User',
        avatar_url: null,
        timezone: 'Europe/London',
        departments: [],
      };
      mockSupabaseQuery.error = null;
      mockSupabase.from.mockReturnValueOnce(chain);

      const res = await request(app)
        .put('/api/user/profile')
        .set('x-test-uid', 'test-user-uid')
        .send({ display_name: 'Test User' });

      expect(res.status).toBe(200);
      expect(chain.update.mock.calls[0][0]).not.toHaveProperty('timezone');
    });

    test('saves the rest of the profile when the timezone column is missing', async () => {
      const chain = createChain();
      chain.single = jest.fn()
        .mockResolvedValueOnce({ data: null, error: { message: "Could not find the 'timezone' column of 'profiles' in the schema cache" } })
        .mockResolvedValueOnce({ data: { id: 'test-user-uid', email: 'a@b.test', display_name: 'New Name', avatar_url: null, departments: [] }, error: null });
      mockSupabase.from.mockReturnValueOnce(chain).mockReturnValueOnce(chain);

      const res = await request(app)
        .put('/api/user/profile')
        .set('x-test-uid', 'test-user-uid')
        .send({ display_name: 'New Name', timezone: 'Asia/Kolkata' });

      expect(res.status).toBe(200);
      expect(res.body.display_name).toBe('New Name');
      expect(res.body.warning).toMatch(/timezone/i);
      expect(chain.update.mock.calls[0][0]).toHaveProperty('timezone', 'Asia/Kolkata');
      expect(chain.update.mock.calls[1][0]).not.toHaveProperty('timezone');
    });
  });

  describe('POST /api/cloudinary/avatar', () => {
    let previous;
    beforeEach(() => {
      previous = [process.env.CLOUDINARY_CLOUDNAME, process.env.CLOUDINARY_API_KEY, process.env.CLOUDINARY_API_SECREAT];
      process.env.CLOUDINARY_CLOUDNAME = 'test';
      process.env.CLOUDINARY_API_KEY = 'test';
      process.env.CLOUDINARY_API_SECREAT = 'test';
    });
    afterEach(() => {
      ['CLOUDINARY_CLOUDNAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECREAT'].forEach((name, index) => {
        if (previous[index] === undefined) delete process.env[name];
        else process.env[name] = previous[index];
      });
    });

    test('returns and saves the versioned delivery URL', async () => {
      const chain = createChain();
      mockSupabase.from.mockReturnValueOnce(chain);
      const png = await require('sharp')({ create: { width: 48, height: 48, channels: 3, background: 'blue' } }).png().toBuffer();
      const res = await request(app).post('/api/cloudinary/avatar').set('x-test-uid', 'test-user-uid')
        .attach('file', png, { filename: 'avatar.png', contentType: 'image/png' });
      expect(res.status).toBe(200);
      expect(res.body.version).toBe(2);
      expect(res.body.secure_url).toContain('/v2/');
      expect(chain.upsert).toHaveBeenCalledWith(expect.objectContaining({ avatar_url: res.body.secure_url }));
      expect(mockCloudinaryUpload).toHaveBeenCalledWith(expect.objectContaining({ overwrite: true, invalidate: true }), expect.any(Function));
    });

    test('does not claim upload success when the profile URL could not be saved', async () => {
      mockSupabaseQuery.error = { message: 'Profile database unavailable' };
      const png = await require('sharp')({ create: { width: 48, height: 48, channels: 3, background: 'blue' } }).png().toBuffer();
      const res = await request(app).post('/api/cloudinary/avatar').set('x-test-uid', 'test-user-uid')
        .attach('file', png, { filename: 'avatar.png', contentType: 'image/png' });
      expect(res.status).toBe(500);
      expect(res.body.error).toContain('Could not save profile photo');
    });
  });
});

describe('Google Drive OAuth callback', () => {
  test('G1: returns 400 when code or state is missing', async () => {
    const missing = await request(app).get('/api/google-drive/callback');
    expect(missing.status).toBe(400);
    const noState = await request(app).get('/api/google-drive/callback?code=abc');
    expect(noState.status).toBe(400);
  });

  test('G2: rejects forged/plain-uid state without calling Google', async () => {
    const res = await request(app).get('/api/google-drive/callback?code=abc&state=test-user-uid');
    expect(res.status).toBe(400);
  });
});

// ==========================================
// SPREADSHEETS
// ==========================================

describe('Spreadsheets API', () => {
  test('S1: POST creates a new spreadsheet', async () => {
    const res = await request(app)
      .post('/api/spreadsheets')
      .set('x-test-uid', 'test-user-uid')
      .send({ name: 'My Sheet', sheets: [{ data: [['a', 'b']] }] });

    expect(res.status).toBe(200);
    expect(res.body.spreadsheet).toBeDefined();
    expect(res.body.spreadsheet.name).toBe('My Sheet');
  });

  test('S2: POST returns 400 when name is missing', async () => {
    const res = await request(app)
      .post('/api/spreadsheets')
      .set('x-test-uid', 'test-user-uid')
      .send({ sheets: [] });

    expect(res.status).toBe(400);
  });

  test('S3: POST never overwrites a file of the same name unless told to', async () => {
    await createSpreadsheet('test-user-uid', 'Dup Sheet', [{ data: [['old']] }]);

    const refused = await request(app).post('/api/spreadsheets').set('x-test-uid', 'test-user-uid').send({ name: ' Dup Sheet ', sheets: [{ data: [['new']] }] });
    expect([refused.status, refused.body.error]).toEqual([409, 'You already have a file named "Dup Sheet". Choose another name.']);

    const res = await request(app)
      .post('/api/spreadsheets')
      .set('x-test-uid', 'test-user-uid')
      .send({ name: 'Dup Sheet', replace: true, sheets: [{ data: [['new']] }] });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('updated');
  });

  test('S4: GET lists all spreadsheets for user', async () => {
    await createSpreadsheet('test-user-uid', 'Sheet 1');
    await createSpreadsheet('test-user-uid', 'Sheet 2');
    await createSpreadsheet('other-user', 'Other Sheet');

    const res = await request(app)
      .get('/api/spreadsheets')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.spreadsheets).toHaveLength(2);
  });

  test('S5: GET /count returns count and limit', async () => {
    await createSpreadsheet('test-user-uid', 'Sheet 1');
    await createSpreadsheet('test-user-uid', 'Sheet 2');

    const res = await request(app)
      .get('/api/spreadsheets/count')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.limit).toBe(20);
  });

  test('S6: GET /:id returns 404 for nonexistent spreadsheet', async () => {
    const res = await request(app)
      .get('/api/spreadsheets/507f1f77bcf86cd799439011')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(404);
  });

  test('S7: GET /:id returns spreadsheet for owner', async () => {
    const sheet = await createSpreadsheet('test-user-uid', 'My Sheet', [{ data: [['a']] }]);

    const res = await request(app)
      .get(`/api/spreadsheets/${sheet._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.spreadsheet.name).toBe('My Sheet');
  });

  test('S8: PUT updates spreadsheet', async () => {
    const sheet = await createSpreadsheet('test-user-uid', 'Original');

    const res = await request(app)
      .put(`/api/spreadsheets/${sheet._id}`)
      .set('x-test-uid', 'test-user-uid')
      .send({ name: 'Updated', sheets: [{ data: [['x']] }] });

    expect(res.status).toBe(200);
    expect(res.body.spreadsheet.name).toBe('Updated');
  });

  test('S9: DELETE removes spreadsheet', async () => {
    const sheet = await createSpreadsheet('test-user-uid', 'To Delete');

    const res = await request(app)
      .delete(`/api/spreadsheets/${sheet._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('deleted');
  });

  test('S15: GET/PUT/DELETE/:id/headers return 400 for malformed ObjectIds', async () => {
    const get = await request(app).get('/api/spreadsheets/not-an-id').set('x-test-uid', 'test-user-uid');
    expect(get.status).toBe(400);
    const put = await request(app).put('/api/spreadsheets/not-an-id').set('x-test-uid', 'test-user-uid').send({ name: 'x' });
    expect(put.status).toBe(400);
    const del = await request(app).delete('/api/spreadsheets/not-an-id').set('x-test-uid', 'test-user-uid');
    expect(del.status).toBe(400);
    const head = await request(app).get('/api/spreadsheets/not-an-id/headers').set('x-test-uid', 'test-user-uid');
    expect(head.status).toBe(400);
  });

  test('S10: DELETE returns 404 for other user spreadsheet', async () => {
    const sheet = await createSpreadsheet('other-user', 'Not Mine');

    const res = await request(app)
      .delete(`/api/spreadsheets/${sheet._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(404);
  });

  test('S11: POST returns 409 when limit reached', async () => {
    // Create 20 spreadsheets
    for (let i = 0; i < 20; i++) {
      await createSpreadsheet('test-user-uid', `Sheet ${i}`);
    }

    const res = await request(app)
      .post('/api/spreadsheets')
      .set('x-test-uid', 'test-user-uid')
      .send({ name: 'Over Limit Sheet', sheets: [] });

    expect(res.status).toBe(409);
    expect(res.body.limit).toBe(20);

    // A file that is there already can still be saved.
    const again = await request(app).post('/api/spreadsheets').set('x-test-uid', 'test-user-uid').send({ name: 'Sheet 3', replace: true, sheets: [] });
    expect(again.status).toBe(200);
  });

  test('S12: GET /:id/headers extracts headers from dense data', async () => {
    const sheet = await createSpreadsheet('test-user-uid', 'Headers Sheet', [{
      data: [
        [{ m: 'Name' }, { m: 'Email' }, { m: 'Phone' }],
        ['John', 'john@test.com', '555-1234'],
      ],
    }]);

    const res = await request(app)
      .get(`/api/spreadsheets/${sheet._id}/headers`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.headers).toEqual(['Name', 'Email', 'Phone']);
  });

  test('S13: GET /:id/headers extracts headers from sparse celldata', async () => {
    const sheet = await createSpreadsheet('test-user-uid', 'Sparse Sheet', [{
      celldata: [
        { r: 0, c: 0, v: { m: 'First', v: 'First' } },
        { r: 0, c: 1, v: { m: 'Second', v: 'Second' } },
        { r: 1, c: 0, v: { m: 'Data', v: 'Data' } },
      ],
    }]);

    const res = await request(app)
      .get(`/api/spreadsheets/${sheet._id}/headers`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.headers).toEqual(['First', 'Second']);
  });

  test('S14: GET /metadata returns computed metadata', async () => {
    await createSpreadsheet('test-user-uid', 'Meta Sheet', [{
      data: [['a', 'b', 'c'], ['1', '2', '3'], ['4', '5', '6']],
    }]);

    const res = await request(app)
      .get('/api/spreadsheets/metadata')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.spreadsheets).toHaveLength(1);
    expect(res.body.spreadsheets[0].maxRows).toBe(3);
    expect(res.body.spreadsheets[0].maxCols).toBe(3);
    expect(res.body.spreadsheets[0].sheetCount).toBe(1);
  });

  test('S15: GET /metadata counts filled cells, also for blank and very large sheets', async () => {
    const cell = (v) => ({ v, m: String(v) });
    await createSpreadsheet('test-user-uid', 'Blank', [{ row: 84, column: 60, celldata: [] }]);
    await createSpreadsheet('test-user-uid', 'Padded', [{
      row: 84, column: 60, data: [[cell('Name'), cell('Email'), null], [cell('Ada'), { bg: '#fff' }, null], [null, null, null]],
    }]);
    await createSpreadsheet('test-user-uid', 'Large', [{ celldata: Array.from({ length: 200000 }, (_, i) => ({ r: i, c: 0, v: 1 })) }]);

    const res = await request(app).get('/api/spreadsheets/metadata').set('x-test-uid', 'test-user-uid');
    expect(res.status).toBe(200);
    const size = Object.fromEntries(res.body.spreadsheets.map((f) => [f.name, [f.maxRows, f.maxCols]]));
    expect(size).toEqual({ Blank: [0, 0], Padded: [2, 2], Large: [200000, 1] });
  });
});

// ==========================================
// MEETINGS & ALERTS
// ==========================================

describe('Meetings API', () => {
  test('M1: GET /api/meetings returns user meetings', async () => {
    mockSupabaseQuery.data = [
      { id: 'm1', user_id: 'test-user-uid', title: 'Team Standup', start_time: null, end_time: null, duration_minutes: 30, attendees: [], ai_project: 'Project A', ai_confidence: 0.85, requires_human_review: false, created_at: new Date().toISOString() },
    ];
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .get('/api/meetings')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.meetings).toHaveLength(1);
    expect(res.body.meetings[0].title).toBe('Team Standup');
    // 30 min × 1 attendee (minimum) = 0.5 person-hours; no money fields
    expect(res.body.meetings[0].hours).toBe(0.5);
    expect(res.body.meetings[0].personHours).toBe(0.5);
    expect(res.body.meetings[0].cost).toBeUndefined();
    expect(res.body.hourlyRate).toBeUndefined();
  });

  test('M2: POST /api/meetings creates a meeting', async () => {
    mockSupabaseQuery.data = {
      id: 'm2',
      user_id: 'test-user-uid',
      title: 'New Meeting',
      start_time: new Date().toISOString(),
      end_time: new Date().toISOString(),
      duration_minutes: 45,
      attendees: ['alice', 'bob'],
      ai_project: 'Project B',
      ai_confidence: 0.9,
      requires_human_review: false,
    };
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .post('/api/meetings')
      .set('x-test-uid', 'test-user-uid')
      .send({
        title: 'New Meeting',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        durationMinutes: 45,
        attendees: ['alice', 'bob'],
        aiProject: 'Project B',
        aiConfidence: 0.9,
        requiresHumanReview: false,
      });

    expect(res.status).toBe(200);
    expect(res.body.meeting).toBeDefined();
    expect(res.body.meeting.title).toBe('New Meeting');
  });

  test('M3: DELETE /api/meetings/:id deletes meeting', async () => {
    mockSupabaseQuery.data = null;
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .delete('/api/meetings/m1')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('deleted');
  });
});

describe('Alerts API', () => {
  test('AL1: GET /api/alerts returns user alerts', async () => {
    mockSupabaseQuery.data = [
      { id: 'a1', user_id: 'test-user-uid', type: 'info', title: 'Test Alert', description: 'Test desc', resolved: false, created_at: new Date().toISOString() },
    ];
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .get('/api/alerts')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.alerts).toHaveLength(1);
    expect(res.body.alerts[0].title).toBe('Test Alert');
  });

  test('AL2: POST /api/alerts creates an alert', async () => {
    mockSupabaseQuery.data = {
      id: 'a2',
      user_id: 'test-user-uid',
      type: 'warning',
      title: 'Warning Alert',
      description: 'Something happened',
      resolved: false,
    };
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .post('/api/alerts')
      .set('x-test-uid', 'test-user-uid')
      .send({ type: 'warning', title: 'Warning Alert', description: 'Something happened' });

    expect(res.status).toBe(200);
    expect(res.body.alert).toBeDefined();
    expect(res.body.alert.title).toBe('Warning Alert');
  });

  test('AL2b: POST /api/alerts without a title returns 400', async () => {
    const res = await request(app)
      .post('/api/alerts')
      .set('x-test-uid', 'test-user-uid')
      .send({ type: 'budget', description: 'no title' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('title is required');
  });

  test('AL3: PUT /api/alerts/:id/resolve resolves alert', async () => {
    mockSupabaseQuery.data = {
      id: 'a1',
      user_id: 'test-user-uid',
      type: 'info',
      title: 'Resolved Alert',
      resolved: true,
    };
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .put('/api/alerts/a1/resolve')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.alert.resolved).toBe(true);
  });

  test('AL4: DELETE /api/alerts/:id deletes alert', async () => {
    mockSupabaseQuery.data = null;
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .delete('/api/alerts/a1')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('deleted');
  });
});

// ==========================================
// TIME BUDGETS (hours, not money)
// ==========================================

describe('Time budgets and projects', () => {
  const uid = 'time-budget-user';

  test('TB1: budgets are hours and the project list reports the same value', async () => {
    const created = await request(app)
      .post('/api/projects')
      .set('x-test-uid', uid)
      .send({ code: 'TB-01', name: 'Budget Sync Project' });
    expect(created.status).toBe(201);
    expect(created.body.project.budget).toBe(0);

    const budget = await request(app)
      .post('/api/budgets')
      .set('x-test-uid', uid)
      .send({ project: 'Budget Sync Project', monthlyHours: 5 });
    expect(budget.status).toBe(201);
    expect(budget.body.budget.monthlyHours).toBe(5);

    const list = await request(app).get('/api/projects').set('x-test-uid', uid);
    expect(list.status).toBe(200);
    const p = list.body.projects.find((x) => x.code === 'TB-01');
    expect(p.budget).toBe(5);
  });

  test('TB6: deleting a time budget clears it on the project list too', async () => {
    await request(app).post('/api/projects').set('x-test-uid', uid)
      .send({ code: 'TB-06', name: 'Delete Sync Project', monthlyHours: 12 });
    const budgets = await request(app).get('/api/budgets').set('x-test-uid', uid);
    const b = budgets.body.budgets.find((x) => x.project === 'Delete Sync Project');
    expect(b.monthlyHours).toBe(12);
    const del = await request(app).delete(`/api/budgets/${b._id}`).set('x-test-uid', uid);
    expect(del.status).toBe(200);
    const list = await request(app).get('/api/projects').set('x-test-uid', uid);
    expect(list.body.projects.find((x) => x.code === 'TB-06').budget).toBe(0);
  });

  test('TB2: a budget needs a non-negative number of hours', async () => {
    const res = await request(app)
      .post('/api/budgets')
      .set('x-test-uid', uid)
      .send({ project: 'Budget Sync Project', monthlyHours: -1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('monthlyHours');
  });

  test('TB4: budget overview only counts meetings inside this UTC month', async () => {
    mockSupabase.from.mockClear();
    mockSupabaseQuery.data = [];
    mockSupabaseQuery.error = null;
    const res = await request(app).get('/api/budgets/overview').set('x-test-uid', uid);
    expect(res.status).toBe(200);
    const chain = mockSupabase.from.mock.results.find((r, i) => mockSupabase.from.mock.calls[i][0] === 'meetings').value;
    const { monthStart, monthEnd } = require('../utils/meetingCost').currentBudgetMonth();
    expect(chain.gte).toHaveBeenCalledWith('start_time', monthStart);
    expect(chain.lt).toHaveBeenCalledWith('start_time', monthEnd);
    mockSupabaseQuery.data = null;
  });

  test('TB5: 99.7% of a budget is not reported as 100%', async () => {
    await request(app).post('/api/budgets').set('x-test-uid', uid)
      .send({ project: 'Almost Full Project', monthlyHours: 10 });
    mockSupabaseQuery.data = [{
      duration_minutes: 598, attendees: [{ name: 'A' }],
      ai_project: 'Almost Full Project', start_time: new Date().toISOString(),
    }];
    mockSupabaseQuery.error = null;
    const res = await request(app).get('/api/budgets/overview').set('x-test-uid', uid);
    mockSupabaseQuery.data = null;
    expect(res.status).toBe(200);
    const row = res.body.rows.find((r) => r.project === 'Almost Full Project');
    expect(row.usedHours).toBeCloseTo(9.97, 2);
    expect(row.pct).toBe(99);
  });

  test('EX1: meetings export includes attendees and person-hours', async () => {
    mockSupabaseQuery.data = [{
      title: 'Export check', ai_project: 'P', ai_confidence: 90,
      duration_minutes: 45, attendees: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
      start_time: '2026-12-15T08:30:00Z',
    }];
    mockSupabaseQuery.error = null;
    const res = await request(app).get('/api/export?scope=meetings&format=json').set('x-test-uid', uid);
    mockSupabaseQuery.data = null;
    expect(res.status).toBe(200);
    expect(res.body.rows[0]).toMatchObject({ Attendees: 3, PersonHours: 2.25, DurationMinutes: 45 });
  });

  test('EX2: projects export uses the time budget, not the stale project field', async () => {
    await request(app).post('/api/projects').set('x-test-uid', uid)
      .send({ code: 'EX-02', name: 'Export Budget Project', monthlyHours: 12 });
    await request(app).post('/api/budgets').set('x-test-uid', uid)
      .send({ project: 'Export Budget Project', monthlyHours: 5 });
    const res = await request(app).get('/api/export?scope=projects&format=json').set('x-test-uid', uid);
    expect(res.status).toBe(200);
    expect(res.body.rows.find((r) => r.Code === 'EX-02').MonthlyHoursBudget).toBe(5);
  });

  test('TB3: money endpoints are gone', async () => {
    const rates = await request(app).get('/api/rates').set('x-test-uid', uid);
    const cost = await request(app).post('/api/meetings/cost').set('x-test-uid', uid).send({ durationMinutes: 60 });
    expect(rates.status).toBe(404);
    expect(cost.status).toBe(404);
  });
});

describe('Interviews API', () => {
  test('I1: PATCH rejects a status outside scheduled/completed/cancelled', async () => {
    const created = await request(app).post('/api/interviews').set('x-test-uid', 'test-user-uid')
      .send({ candidateName: 'Ada', scheduledAt: '2026-12-24T04:30:00.000Z', sendInvite: false });
    expect(created.status).toBe(201);
    const id = created.body.interview._id;

    const bad = await request(app).patch(`/api/interviews/${id}`).set('x-test-uid', 'test-user-uid').send({ status: 'bogus' });
    expect(bad.status).toBe(400);

    const ok = await request(app).patch(`/api/interviews/${id}`).set('x-test-uid', 'test-user-uid').send({ status: 'completed' });
    expect(ok.status).toBe(200);
    expect(ok.body.interview.status).toBe('completed');
  });
});

describe('Knowledge Base upload errors', () => {
  test('a file over 5 MB gets a readable message in `detail` (read by the KB page) and `error`', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1, 'a');
    const res = await request(app)
      .post('/api/kb/ingest/file')
      .set('x-test-uid', 'kb-size-user')
      .attach('file', big, 'big.txt');
    expect(res.status).toBe(400);
    expect(res.body.detail).toBe('File too large. Maximum size is 5MB.');
    expect(res.body.error).toBe('File too large. Maximum size is 5MB.');
  });

  test('an unsupported type is rejected with a clear message', async () => {
    const res = await request(app)
      .post('/api/kb/ingest/file')
      .set('x-test-uid', 'kb-size-user')
      .attach('file', Buffer.from('not text'), 'photo.png');
    expect(res.status).toBe(415);
    expect(res.body.detail).toMatch(/Unsupported file type/);
  });
});

describe('Contributor wall', () => {
  test("GitHub's test account cannot be added", async () => {
    const res = await request(app).post('/api/collaborators').send({ username: '@OctoCat' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/test account/);
  });

  test('starting the server removed the test record and nothing else', () => {
    expect(contributorsAfterStart).toEqual(['a-real-person']);
  });
});

describe('CORS rejection', () => {
  let corsApp;
  beforeAll(() => {
    const prev = process.env.CORS_ORIGINS;
    process.env.CORS_ORIGINS = 'http://allowed.test';
    jest.isolateModules(() => { corsApp = require('../index.js'); });
    if (prev === undefined) delete process.env.CORS_ORIGINS; else process.env.CORS_ORIGINS = prev;
  });

  test('a listed origin gets the CORS header', async () => {
    const res = await request(corsApp).get('/api/collaborators').set('Origin', 'http://allowed.test');
    expect(res.headers['access-control-allow-origin']).toBe('http://allowed.test');
  });

  test('another origin gets a JSON 403, not a 500', async () => {
    const res = await request(corsApp).get('/api/collaborators').set('Origin', 'http://evil.example');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Origin not allowed');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('Recruiter access codes (end-to-end encrypted applications)', () => {
  const { webcrypto } = require('crypto');
  const subtle = webcrypto.subtle;
  const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  const b64 = (buf) => Buffer.from(buf).toString('base64');
  let pair; let publicJwk; let privateJwk; let code;

  beforeAll(async () => {
    pair = await subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
    publicJwk = await subtle.exportKey('jwk', pair.publicKey);
    privateJwk = await subtle.exportKey('jwk', pair.privateKey);
  });

  async function encryptFor(pub, data) {
    const key = await subtle.importKey('jwk', pub, RSA, false, ['encrypt']);
    const aes = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, aes, Buffer.from(JSON.stringify(data)));
    const wrapped = await subtle.encrypt(RSA, key, await subtle.exportKey('raw', aes));
    return { wrappedKey: b64(wrapped), iv: b64(iv), ciphertext: b64(ct) };
  }

  async function decryptWith(priv, s) {
    const key = await subtle.importKey('jwk', priv, RSA, false, ['decrypt']);
    const raw = await subtle.decrypt(RSA, key, Buffer.from(s.wrappedKey, 'base64'));
    const aes = await subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(s.iv, 'base64') }, aes, Buffer.from(s.ciphertext, 'base64'));
    return JSON.parse(Buffer.from(plain).toString());
  }

  async function makeCode() {
    const res = await request(app).post('/api/recruiter/codes').set('x-test-uid', 'rec-owner').send({ publicKey: publicJwk, formConfig: {} });
    return res.body.code.code;
  }
  async function deliver(c, data, uid = 'rec-candidate') {
    return request(app).post(`/api/recruiter/codes/${c}/submissions`).set('x-test-uid', uid).send(await encryptFor(publicJwk, data));
  }

  test('RC1: creating a code stores only a public key; a private key is refused', async () => {
    const bad = await request(app).post('/api/recruiter/codes').set('x-test-uid', 'rec-owner').send({ publicKey: privateJwk });
    expect(bad.status).toBe(400);

    const res = await request(app).post('/api/recruiter/codes').set('x-test-uid', 'rec-owner')
      .send({ publicKey: publicJwk, formConfig: { requestGithub: true, requestGithubPrivate: true, requestLinkedin: false, evil: 'x' } });
    expect(res.status).toBe(201);
    code = res.body.code.code;
    expect(code).toMatch(/^REC-[A-Z2-9]{10}$/);
    expect(res.body.code.formConfig).toMatchObject({ requestGithub: true, requestGithubPrivate: true, requestLinkedin: false });
    expect(res.body.code.formConfig.evil).toBeUndefined();
  });

  test('RC2: a candidate can read the form and public key, but not the owner', async () => {
    code = await makeCode();
    const res = await request(app).get(`/api/recruiter/codes/${code.toLowerCase()}`).set('x-test-uid', 'rec-candidate');
    expect(res.status).toBe(200);
    expect(res.body.publicKey.n).toBe(publicJwk.n);
    expect(res.body.publicKey.d).toBeUndefined();
    expect(res.body.ownerUid).toBeUndefined();

    expect((await request(app).get('/api/recruiter/codes/REC-ZZZZZZZZZZ').set('x-test-uid', 'rec-candidate')).status).toBe(404);
    expect((await request(app).get('/api/recruiter/codes/nope').set('x-test-uid', 'rec-candidate')).status).toBe(400);
  });

  test('RC3: an application is delivered to the recruiter and only their private key opens it', async () => {
    code = await makeCode();
    const enc = await encryptFor(publicJwk, { idea: 'Offline-first ledger', experience: 2 });
    const sent = await request(app).post(`/api/recruiter/codes/${code}/submissions`).set('x-test-uid', 'rec-candidate').send(enc);
    expect(sent.status).toBe(201);
    expect(sent.body.delivered).toBe(true);

    const inbox = await request(app).get('/api/recruiter/submissions').set('x-test-uid', 'rec-owner');
    expect(inbox.status).toBe(200);
    expect(inbox.body.submissions).toHaveLength(1);
    const s = inbox.body.submissions[0];
    expect(s.code).toBe(code);
    expect(JSON.stringify(s)).not.toMatch(/Offline-first/);
    await expect(decryptWith(privateJwk, s)).resolves.toEqual({ idea: 'Offline-first ledger', experience: 2 });

    const other = await request(app).get('/api/recruiter/submissions').set('x-test-uid', 'rec-candidate');
    expect(other.body.submissions).toHaveLength(0);
  });

  test('RC4: resending replaces the application; malformed or unknown codes are refused', async () => {
    code = await makeCode();
    await deliver(code, { idea: 'First draft' });
    const enc = await encryptFor(publicJwk, { idea: 'Second draft' });
    expect((await request(app).post(`/api/recruiter/codes/${code}/submissions`).set('x-test-uid', 'rec-candidate').send(enc)).status).toBe(201);
    const inbox = await request(app).get('/api/recruiter/submissions').set('x-test-uid', 'rec-owner');
    expect(inbox.body.submissions).toHaveLength(1);
    await expect(decryptWith(privateJwk, inbox.body.submissions[0])).resolves.toEqual({ idea: 'Second draft' });

    const bad = await request(app).post(`/api/recruiter/codes/${code}/submissions`).set('x-test-uid', 'rec-candidate')
      .send({ ...enc, ciphertext: 'not base64!' });
    expect(bad.status).toBe(400);
    expect((await request(app).post('/api/recruiter/codes/REC-ZZZZZZZZZZ/submissions').set('x-test-uid', 'rec-candidate').send(enc)).status).toBe(404);
  });

  test('RC5: only the owner can revoke a code, which removes its applications', async () => {
    code = await makeCode();
    await deliver(code, { idea: 'x' });
    expect((await request(app).delete(`/api/recruiter/codes/${code}`).set('x-test-uid', 'rec-candidate')).status).toBe(404);
    const list = await request(app).get('/api/recruiter/codes').set('x-test-uid', 'rec-owner');
    expect(list.body.codes.find((c) => c.code === code).submissions).toBe(1);

    const del = await request(app).delete(`/api/recruiter/codes/${code}`).set('x-test-uid', 'rec-owner');
    expect(del.status).toBe(200);
    expect(del.body.submissionsDeleted).toBe(1);
    expect((await request(app).get('/api/recruiter/submissions').set('x-test-uid', 'rec-owner')).body.submissions).toHaveLength(0);
  });
});
