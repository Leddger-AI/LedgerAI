/**
 * Email Automation API Tests
 * Tests: Email Drafts CRUD, Config CRUD, Test Send, Campaign Send,
 *        Scheduling, Send Log, Campaigns List
 * Uses MongoDB Memory Server for Mongoose models, mocks Supabase + Nodemailer
 */
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

// The SMTP host is resolved before connecting; tests have no real DNS.
jest.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '142.250.102.108', family: 4 }] }));

// Mock supabase client
const mockSupabaseQuery = { data: null, error: null, count: null };

function createChain() {
  const chain = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    upsert: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue(mockSupabaseQuery),
    then: (resolve, reject) => Promise.resolve(mockSupabaseQuery).then(resolve, reject),
  };
  return chain;
}

const mockSupabase = { from: jest.fn(() => createChain()) };
jest.mock('../supabaseClient', () => mockSupabase);

// Mock auth middleware
jest.mock('../middleware/auth', () =>
  jest.fn((req, res, next) => {
    req.user = { uid: req.headers['x-test-uid'] || 'test-user-uid', email: 'test@leddger.ai' };
    next();
  })
);

// Mock scheduler
const mockScheduler = {
  scheduleCampaign: jest.fn(() => Promise.resolve()),
  cancelScheduledCampaign: jest.fn(() => Promise.resolve()),
  stopAgenda: jest.fn(() => Promise.resolve()),
  isAgendaReady: jest.fn(() => true),
  scheduleDraftActivation: jest.fn(() => Promise.resolve()),
  cancelDraftActivation: jest.fn(() => Promise.resolve()),
};
jest.mock('../scheduler', () => mockScheduler);

// Mock emailService
jest.mock('../utils/emailService', () => ({
  sendFormSubmissionEmail: jest.fn(() => Promise.resolve()),
}));

// Mock startupCheck
jest.mock('../startupCheck', () => ({
  runStartupChecks: jest.fn(() => Promise.resolve([])),
}));

// Mock nodemailer
const mockSendMail = jest.fn();
const mockCreateTransport = jest.fn(() => ({ sendMail: mockSendMail }));
jest.mock('nodemailer', () => ({
  createTransport: mockCreateTransport,
}));

// Mock googleapis
jest.mock('googleapis', () => {
  const mockGetAccessToken = jest.fn((cb) => cb(null, 'mock-access-token'));
  return {
    google: {
      auth: {
        OAuth2: jest.fn(() => ({
          setCredentials: jest.fn(),
          getAccessToken: mockGetAccessToken,
        })),
      },
    },
    __mockGetAccessToken: mockGetAccessToken,
  };
});

let mongoServer;
let app;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  await mongoose.connect(mongoUri);
  app = require('../index.js');
  await new Promise(resolve => setTimeout(resolve, 500));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
  jest.clearAllMocks();
  mockSupabaseQuery.data = null;
  mockSupabaseQuery.error = null;
  mockSupabaseQuery.count = null;
  mockSendMail.mockReset();
  mockSendMail.mockResolvedValue({ messageId: 'test-message-id' });
});

const EmailDraft = require('../models/EmailDraft');
const EmailConfig = require('../models/EmailConfig');
const EmailCampaign = require('../models/EmailCampaign');
const EmailAccount = require('../models/EmailAccount');
const { encrypt } = require('../utils/crypto');

const createDraft = async (ownerUid = 'test-user-uid', overrides = {}) => {
  return EmailDraft.create({
    ownerUid,
    subject: 'Test Subject',
    bodyHtml: '<p>Hello {{name}}</p>',
    variables: [{ id: 'name', label: 'Name' }],
    dataSourceType: 'none',
    ...overrides,
  });
};

const createAccount = async (ownerUid = 'test-user-uid', overrides = {}) => {
  return EmailAccount.create({
    ownerUid,
    email: 'test@gmail.com',
    label: 'Test',
    authMethod: 'app_password',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    appPassword: encrypt('testpassword'),
    isDefault: true,
    ...overrides,
  });
};

// Legacy helper — still used for migration tests
const createConfig = async (ownerUid = 'test-user-uid', overrides = {}) => {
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

// What the review step hands to the send request.
const reviewed = async (body, uid = 'test-user-uid') => ({ ...body, review: (await require('../utils/emailCampaignFlow').prepare(uid, body)).review });

// ==========================================
// EMAIL DRAFTS CRUD
// ==========================================

describe('Email Drafts CRUD', () => {
  test('E1: POST /api/email/drafts creates draft', async () => {
    const res = await request(app)
      .post('/api/email/drafts')
      .set('x-test-uid', 'test-user-uid')
      .send({ subject: 'My Email', bodyHtml: '<p>Content</p>', variables: [{ id: 'x', label: 'X' }] });

    expect(res.status).toBe(200);
    expect(res.body.draft).toBeDefined();
    expect(res.body.draft.subject).toBe('My Email');
    expect(res.body.draft.bodyHtml).toBe('<p>Content</p>');
  });

  test('draft saves canonical placeholders for imported column names', async () => {
    const res = await request(app)
      .post('/api/email/drafts')
      .set('x-test-uid', 'test-user-uid')
      .send({ subject: 'Hello {{First Name}}', bodyHtml: '<p>{{E-mail}}</p>' });

    expect(res.status).toBe(200);
    expect(res.body.draft.subject).toBe('Hello {{first_name}}');
    expect(res.body.draft.bodyHtml).toBe('<p>{{email}}</p>');
  });

  test('E41: POST strips scripts, event handlers, and javascript: URLs from bodyHtml', async () => {
    const res = await request(app)
      .post('/api/email/drafts')
      .set('x-test-uid', 'test-user-uid')
      .send({
        subject: 'XSS',
        bodyHtml: '<p onclick="evil()">Hi</p><script>alert(1)</script><a href="javascript:alert(2)">x</a>',
      });

    expect(res.status).toBe(200);
    expect(res.body.draft.bodyHtml).not.toContain('<script');
    expect(res.body.draft.bodyHtml).not.toContain('onclick');
    expect(res.body.draft.bodyHtml).not.toContain('javascript:');
    expect(res.body.draft.bodyHtml).toContain('<p>Hi</p>');
  });

  test('E2: POST returns 400 when bodyHtml is missing', async () => {
    const res = await request(app)
      .post('/api/email/drafts')
      .set('x-test-uid', 'test-user-uid')
      .send({ subject: 'No Body' });

    expect(res.status).toBe(400);
  });

  test('E3: GET /api/email/drafts lists drafts without bodyHtml', async () => {
    await createDraft();
    await createDraft('test-user-uid', { subject: 'Second Draft' });

    const res = await request(app)
      .get('/api/email/drafts')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.drafts).toHaveLength(2);
    expect(res.body.drafts[0].bodyHtml).toBeUndefined();
    expect(res.body.drafts[0].bodyPreview).toBe('<p>Hello {{name}}</p>');
  });

  test('E4: GET /api/email/drafts/:id returns full draft with bodyHtml', async () => {
    const draft = await createDraft();

    const res = await request(app)
      .get(`/api/email/drafts/${draft._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.draft.bodyHtml).toBeDefined();
  });

  test('E5: GET /api/email/drafts/:id returns 404 for nonexistent', async () => {
    const res = await request(app)
      .get('/api/email/drafts/507f1f77bcf86cd799439011')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(404);
  });

  test('E6: PUT /api/email/drafts/:id updates draft fields', async () => {
    const draft = await createDraft();

    const res = await request(app)
      .put(`/api/email/drafts/${draft._id}`)
      .set('x-test-uid', 'test-user-uid')
      .send({ subject: 'Updated Subject', bodyHtml: '<p>New</p>' });

    expect(res.status).toBe(200);
    expect(res.body.draft.subject).toBe('Updated Subject');
    expect(res.body.draft.bodyHtml).toBe('<p>New</p>');
  });

  test('E7: DELETE /api/email/drafts/:id deletes draft', async () => {
    const draft = await createDraft();

    const res = await request(app)
      .delete(`/api/email/drafts/${draft._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('deleted');
  });

  test('E8: DELETE returns 404 for other user draft', async () => {
    const draft = await createDraft('other-user');

    const res = await request(app)
      .delete(`/api/email/drafts/${draft._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(404);
  });
});

// ==========================================
// EMAIL ACCOUNTS (Multi-Account, Encrypted)
// ==========================================

describe('Email Accounts', () => {
  test('E9: GET /api/email/accounts returns empty array when no accounts', async () => {
    const res = await request(app)
      .get('/api/email/accounts')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.accounts).toEqual([]);
  });

  test('E10: GET returns accounts with masked fields', async () => {
    await createAccount();

    const res = await request(app)
      .get('/api/email/accounts')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.accounts).toHaveLength(1);
    expect(res.body.accounts[0].email).toBe('test@gmail.com');
    expect(res.body.accounts[0].authMethod).toBe('app_password');
    expect(res.body.accounts[0].hasAppPassword).toBe(true);
    expect(res.body.accounts[0].appPassword).toBeUndefined();
    expect(res.body.accounts[0].isDefault).toBe(true);
  });

  test('E11: GET returns clientId and hasClientSecret for OAuth2', async () => {
    await createAccount('test-user-uid', {
      authMethod: 'oauth2',
      appPassword: null,
      refreshToken: encrypt('refresh-token-123'),
      clientId: 'client-id-123',
      clientSecret: encrypt('client-secret-123'),
    });

    const res = await request(app)
      .get('/api/email/accounts')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.accounts[0].clientId).toBe('client-id-123');
    expect(res.body.accounts[0].hasClientSecret).toBe(true);
    expect(res.body.accounts[0].hasRefreshToken).toBe(true);
    expect(res.body.accounts[0].clientSecret).toBeUndefined();
  });

  test('E12: POST /api/email/accounts creates account', async () => {
    const res = await request(app)
      .post('/api/email/accounts')
      .set('x-test-uid', 'test-user-uid')
      .send({
        email: 'new@gmail.com',
        label: 'Work',
        authMethod: 'app_password',
        smtpHost: 'smtp.gmail.com',
        smtpPort: 587,
        appPassword: 'newpassword',
      });

    expect(res.status).toBe(201);
    expect(res.body.account.email).toBe('new@gmail.com');
    expect(res.body.account.hasAppPassword).toBe(true);
    expect(res.body.account.isDefault).toBe(true);
  });

  test('E13: POST returns 400 when email is missing', async () => {
    const res = await request(app)
      .post('/api/email/accounts')
      .set('x-test-uid', 'test-user-uid')
      .send({ authMethod: 'app_password' });

    expect(res.status).toBe(400);
  });

  test('E14: POST returns 400 when authMethod is missing', async () => {
    const res = await request(app)
      .post('/api/email/accounts')
      .set('x-test-uid', 'test-user-uid')
      .send({ email: 'test@gmail.com' });

    expect(res.status).toBe(400);
  });

  test('E15: DELETE /api/email/accounts/:id removes account', async () => {
    const account = await createAccount();

    const res = await request(app)
      .delete(`/api/email/accounts/${account._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('deleted');

    const stillExists = await EmailAccount.findById(account._id);
    expect(stillExists).toBeNull();
  });
});

// ==========================================
// EMAIL SEND (CAMPAIGN)
// ==========================================

describe('Email Campaign Send', () => {
  test('E16: POST /api/email/send queues campaign and worker sends frozen content', async () => {
    const draft = await createDraft();
    await createAccount();

    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send(await reviewed({
        draftId: draft._id.toString(),
        recipients: [
          { email: 'alice@test.com', name: 'Alice', variables: { name: 'Alice' } },
          { email: 'bob@test.com', name: 'Bob', variables: { name: 'Bob' } },
        ],
        campaignName: 'Test Campaign',
      }));

    expect(res.status).toBe(202);
    expect(res.body.totalRecipients).toBe(2);
    expect(mockSendMail).not.toHaveBeenCalled();
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    expect(mockSendMail).toHaveBeenCalledTimes(2);
    const campaign = await EmailCampaign.findById(res.body.campaignId);
    expect(campaign.status).toBe('sent');
    expect(campaign.sentCount).toBe(2);

    // Verify variable substitution was called
    const firstCallArgs = mockSendMail.mock.calls[0][0];
    expect(firstCallArgs.subject).toBe('Test Subject');
    expect(firstCallArgs.html).toContain('Alice');
  });

  test('E17: POST /api/email/send returns 400 when draftId missing', async () => {
    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send({ recipients: [{ email: 'a@b.com' }] });

    expect(res.status).toBe(400);
  });

  test('E18: POST /api/email/send returns 400 when recipients empty', async () => {
    const draft = await createDraft();

    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send({ draftId: draft._id.toString(), recipients: [] });

    expect(res.status).toBe(400);
  });

  test('E19: POST /api/email/send returns 404 for nonexistent draft', async () => {
    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send({ draftId: '507f1f77bcf86cd799439011', recipients: [{ email: 'a@b.com' }] });

    expect(res.status).toBe(404);
  });

  test('E20: POST /api/email/send returns 400 when no email account', async () => {
    const draft = await createDraft();

    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send({ draftId: draft._id.toString(), recipients: [{ email: 'a@b.com' }] });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('email account');
  });

  test('E21: POST /api/email/send tracks failed sends', async () => {
    const draft = await createDraft();
    await createAccount();

    mockSendMail
      .mockResolvedValueOnce({ messageId: 'ok' })
      .mockRejectedValueOnce(new Error('SMTP error'));

    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send(await reviewed({
        draftId: draft._id.toString(),
        recipients: [
          { email: 'good@test.com', variables: { name: 'Good' } },
          { email: 'bad@test.com', variables: { name: 'Bad' } },
        ],
      }));

    expect(res.status).toBe(202);
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    const campaign = await EmailCampaign.findById(res.body.campaignId);
    expect(campaign.status).toBe('partial');
    expect(campaign.sentCount).toBe(1);
    expect(campaign.failedCount).toBe(1);
  });

  test('E21b: POST /api/email/send fails recipients with unmapped {{variables}} instead of mailing raw', async () => {
    const draft = await createDraft();
    await createAccount();

    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send(await reviewed({
        draftId: draft._id.toString(),
        recipients: [
          { email: 'mapped@test.com', variables: { name: 'Mapped' } },
          { email: 'unmapped@test.com', variables: {} },
        ],
      }));

    expect(res.status).toBe(202);
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    const campaign = await EmailCampaign.findById(res.body.campaignId);
    expect(campaign.status).toBe('partial');
    expect(campaign.sentCount).toBe(1);
    expect(campaign.failedCount).toBe(1);
  });

  test('E22: POST /api/email/send inserts into Supabase email_send_log', async () => {
    const draft = await createDraft();
    await createAccount();

    const res = await request(app)
      .post('/api/email/send')
      .set('x-test-uid', 'test-user-uid')
      .send(await reviewed({
        draftId: draft._id.toString(),
        recipients: [{ email: 'a@b.com', variables: {} }],
      }));

    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    expect(mockSupabase.from).toHaveBeenCalledWith('email_send_log');
  });

  test('E42: duplicate requestId queues only one campaign', async () => {
    const draft = await createDraft();
    await createAccount();
    const body = await reviewed({ draftId: draft._id.toString(), requestId: 'same-click', recipients: [{ email: 'a@b.com', variables: { name: 'A' } }] });
    const first = await request(app).post('/api/email/send').send(body);
    const second = await request(app).post('/api/email/send').send(body);
    expect(first.status).toBe(202);
    expect(second.status).toBe(202);
    expect(second.body.campaignId).toBe(first.body.campaignId);
    expect(await EmailCampaign.countDocuments()).toBe(1);
    expect(mockScheduler.scheduleCampaign).toHaveBeenCalledTimes(1);
  });

  test('duplicate schedule request returns its campaign even after the submitted time passes', async () => {
    const draft = await createDraft();
    await createAccount();
    const body = await reviewed({
      draftId: draft._id.toString(), requestId: 'schedule-same-click',
      scheduledAt: new Date(Date.now() + 60000).toISOString(),
      recipients: [{ email: 'a@b.com', variables: {} }],
    });
    const first = await request(app).post('/api/email/schedule').send(body);
    const second = await request(app).post('/api/email/schedule').send({ ...body, scheduledAt: new Date(Date.now() - 60000).toISOString() });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.campaignId).toBe(first.body.campaignId);
    expect(await EmailCampaign.countDocuments()).toBe(1);
  });

  test('E43: queued campaign sends the previewed snapshot after draft edits', async () => {
    const draft = await createDraft();
    await createAccount();
    const res = await request(app).post('/api/email/send').send(await reviewed({ draftId: draft._id.toString(), recipients: [{ email: 'a@b.com', variables: { name: 'Original' } }] }));
    await EmailDraft.updateOne({ _id: draft._id }, { subject: 'Changed', bodyHtml: '<p>Changed</p>' });
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    expect(mockSendMail.mock.calls[0][0].subject).toBe('Test Subject');
    expect(mockSendMail.mock.calls[0][0].html).toContain('Original');
  });

  test('unbound legacy placeholders never reach SMTP', async () => {
    const draft = await createDraft('test-user-uid', { bodyHtml: '<p>{{E-mail}}</p>' });
    await createAccount();
    const res = await request(app).post('/api/email/send').send(await reviewed({
      draftId: draft._id.toString(), recipients: [{ email: 'a@b.com', variables: {} }],
    }));
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    const campaign = await EmailCampaign.findById(res.body.campaignId);
    expect(campaign.status).toBe('failed');
    expect(campaign.recipients[0].error).toContain('Unmapped variable {{E-mail}}');
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  test('E44: suppressed recipients are skipped and mixed delivery is partial', async () => {
    const draft = await createDraft();
    await createAccount();
    await require('../models/EmailSuppression').create({ ownerUid: 'test-user-uid', email: 'a@b.com' });
    const res = await request(app).post('/api/email/send').send(await reviewed({ draftId: draft._id.toString(), recipients: [
      { email: 'a@b.com', variables: { name: 'A' } },
      { email: 'b@b.com', variables: { name: 'B' } },
    ] }));
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    const campaign = await EmailCampaign.findById(res.body.campaignId);
    expect(campaign.suppressedCount).toBe(1);
    expect(campaign.sentCount).toBe(1);
    expect(campaign.status).toBe('partial');
    expect(campaign.recipients[0].status).toBe('suppressed');
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  test('E45: recovery marks interrupted attempts unknown and requeues waiting campaigns', async () => {
    const draft = await createDraft();
    const interrupted = await EmailCampaign.create({ ownerUid: 'test-user-uid', draftId: draft._id, status: 'sending', recipients: [{ email: 'a@b.com', status: 'sending' }] });
    await EmailCampaign.create({ ownerUid: 'test-user-uid', draftId: draft._id, status: 'queued', scheduledAt: new Date(), recipients: [{ email: 'b@b.com' }] });
    await require('../utils/emailCampaignFlow').reconcileCampaigns();
    const recovered = await EmailCampaign.findById(interrupted._id);
    expect(recovered.status).toBe('needs_review');
    expect(recovered.recipients[0].status).toBe('unknown');
    expect(mockScheduler.scheduleCampaign).toHaveBeenCalledTimes(1);
  });

  test('E46: unknown recipients require explicit retry confirmation', async () => {
    const draft = await createDraft();
    await createAccount();
    const original = await EmailCampaign.create({ ownerUid: 'test-user-uid', draftId: draft._id, status: 'needs_review', snapshot: { subject: 'Frozen', bodyHtml: '<p>Frozen</p>', senderEmail: 'test@gmail.com' }, recipients: [{ email: 'a@b.com', status: 'unknown' }] });
    const body = { recipientIds: [original.recipients[0]._id.toString()] };
    const blocked = await request(app).post(`/api/email/campaigns/${original._id}/retry`).send(body);
    expect(blocked.status).toBe(409);
    const accepted = await request(app).post(`/api/email/campaigns/${original._id}/retry`).send({ ...body, includeUnknown: true });
    expect(accepted.status).toBe(202);
    const retry = await EmailCampaign.findById(accepted.body.campaignId);
    expect(retry.parentCampaignId.toString()).toBe(original._id.toString());
  });

  test('E47: unsubscribe requires a signed campaign-specific link', async () => {
    const draft = await createDraft();
    const campaign = await EmailCampaign.create({ ownerUid: 'test-user-uid', draftId: draft._id, recipients: [{ email: 'a@b.com' }] });
    const { unsubscribeToken } = require('../utils/emailCampaignFlow');
    const token = unsubscribeToken(campaign._id, 'a@b.com');
    const bad = await request(app).post('/api/email/unsubscribe').send({ token: token + 'x' });
    expect(bad.status).toBe(400);
    const good = await request(app).post('/api/email/unsubscribe').send({ token });
    expect(good.status).toBe(200);
    expect(await require('../models/EmailSuppression').exists({ ownerUid: 'test-user-uid', email: 'a@b.com' })).toBeTruthy();
  });

  test('one-click unsubscribe requires the signed URL and the RFC 8058 form field', async () => {
    const draft = await createDraft();
    const campaign = await EmailCampaign.create({ ownerUid: 'test-user-uid', draftId: draft._id, recipients: [{ email: 'a@b.com' }] });
    const { unsubscribeToken } = require('../utils/emailCampaignFlow');
    const url = `/api/email/unsubscribe/one-click?token=${encodeURIComponent(unsubscribeToken(campaign._id, 'a@b.com'))}`;
    const get = await request(app).get(url);
    expect(get.status).toBe(302);
    expect(await require('../models/EmailSuppression').countDocuments()).toBe(0);
    expect((await request(app).post(url).type('form').send({ wrong: 'One-Click' })).status).toBe(400);
    expect((await request(app).post(`${url}x`).type('form').send({ 'List-Unsubscribe': 'One-Click' })).status).toBe(400);
    expect((await request(app).post(url).send({ 'List-Unsubscribe': 'One-Click' })).status).toBe(415);
    const good = await request(app).post(url).type('form').send({ 'List-Unsubscribe': 'One-Click' });
    expect(good.status).toBe(200);
    expect(await require('../models/EmailSuppression').exists({ ownerUid: 'test-user-uid', email: 'a@b.com' })).toBeTruthy();
  });

  test('delivered mail advertises a direct one-click POST and keeps the human link', async () => {
    const draft = await createDraft();
    await createAccount();
    const res = await request(app).post('/api/email/send').send(await reviewed({ draftId: draft._id.toString(), recipients: [{ email: 'a@b.com', variables: { name: 'A' } }] }));
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    const message = mockSendMail.mock.calls[0][0];
    expect(message.headers['List-Unsubscribe']).toMatch(/^<http:\/\/localhost:5000\/api\/email\/unsubscribe\/one-click\?token=/);
    expect(message.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(message.html).toContain('http://localhost:5173/unsubscribe?token=');
  });

  test('E48: worker claim prevents duplicate delivery', async () => {
    const draft = await createDraft();
    await createAccount();
    const res = await request(app).post('/api/email/send').send(await reviewed({ draftId: draft._id.toString(), recipients: [{ email: 'a@b.com', variables: { name: 'A' } }] }));
    const { processCampaign } = require('../utils/emailCampaignFlow');
    await processCampaign(res.body.campaignId);
    await processCampaign(res.body.campaignId);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  test('E49: SMTP timeout requires review rather than an automatic retry', async () => {
    const draft = await createDraft();
    await createAccount();
    mockSendMail.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
    const res = await request(app).post('/api/email/send').send(await reviewed({ draftId: draft._id.toString(), recipients: [{ email: 'a@b.com', variables: { name: 'A' } }] }));
    await require('../utils/emailCampaignFlow').processCampaign(res.body.campaignId);
    const campaign = await EmailCampaign.findById(res.body.campaignId);
    expect(campaign.status).toBe('needs_review');
    expect(campaign.recipients[0].status).toBe('unknown');
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });
});

// ==========================================
// EMAIL SCHEDULING
// ==========================================

describe('Email Scheduling', () => {
  test('E23: POST /api/email/schedule schedules campaign', async () => {
    const draft = await createDraft();
    await createAccount();

    const futureDate = new Date(Date.now() + 3600000).toISOString();

    const res = await request(app)
      .post('/api/email/schedule')
      .set('x-test-uid', 'test-user-uid')
      .send(await reviewed({
        draftId: draft._id.toString(),
        recipients: [{ email: 'a@b.com', variables: {} }],
        scheduledAt: futureDate,
        campaignName: 'Scheduled Test',
      }));

    expect(res.status).toBe(200);
    expect(res.body.campaignId).toBeDefined();
    expect(res.body.scheduledAt).toBe(futureDate);
    expect(mockScheduler.scheduleCampaign).toHaveBeenCalled();
  });

  test('E24: POST /api/email/schedule rejects past date', async () => {
    const draft = await createDraft();
    await createConfig();

    const pastDate = new Date(Date.now() - 3600000).toISOString();

    const res = await request(app)
      .post('/api/email/schedule')
      .set('x-test-uid', 'test-user-uid')
      .send({
        draftId: draft._id.toString(),
        recipients: [{ email: 'a@b.com', variables: {} }],
        scheduledAt: pastDate,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('future');
  });

  test('E25: POST /api/email/schedule rejects missing scheduledAt', async () => {
    const draft = await createDraft();
    await createConfig();

    const res = await request(app)
      .post('/api/email/schedule')
      .set('x-test-uid', 'test-user-uid')
      .send({
        draftId: draft._id.toString(),
        recipients: [{ email: 'a@b.com', variables: {} }],
      });

    expect(res.status).toBe(400);
  });

  test('E26: POST /api/email/schedule rejects missing draftId', async () => {
    const res = await request(app)
      .post('/api/email/schedule')
      .set('x-test-uid', 'test-user-uid')
      .send({ recipients: [{ email: 'a@b.com' }], scheduledAt: new Date().toISOString() });

    expect(res.status).toBe(400);
  });

  test('E27: GET /api/email/scheduled lists scheduled campaigns', async () => {
    const draft = await createDraft();
    await EmailCampaign.create({
      ownerUid: 'test-user-uid',
      name: 'Scheduled 1',
      draftId: draft._id,
      status: 'scheduled',
      scheduledAt: new Date(Date.now() + 3600000),
      recipients: [{ email: 'a@b.com', status: 'pending' }],
    });

    const res = await request(app)
      .get('/api/email/scheduled')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.campaigns).toHaveLength(1);
    expect(res.body.campaigns[0].name).toBe('Scheduled 1');
  });

  test('E28: DELETE /api/email/schedule/:campaignId cancels scheduled campaign', async () => {
    const draft = await createDraft();
    const campaign = await EmailCampaign.create({
      ownerUid: 'test-user-uid',
      name: 'To Cancel',
      draftId: draft._id,
      status: 'scheduled',
      scheduledAt: new Date(Date.now() + 3600000),
      recipients: [],
    });

    const res = await request(app)
      .delete(`/api/email/schedule/${campaign._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('cancelled');
    expect(mockScheduler.cancelScheduledCampaign).toHaveBeenCalled();

    const updated = await EmailCampaign.findById(campaign._id);
    expect(updated.status).toBe('cancelled');
  });

  test('E29: DELETE /api/email/schedule/:campaignId returns 400 for non-scheduled campaign', async () => {
    const draft = await createDraft();
    const campaign = await EmailCampaign.create({
      ownerUid: 'test-user-uid',
      name: 'Already Sent',
      draftId: draft._id,
      status: 'sent',
      recipients: [],
    });

    const res = await request(app)
      .delete(`/api/email/schedule/${campaign._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(400);
  });

  test('E30: DELETE /api/email/schedule/:campaignId returns 404 for other user campaign', async () => {
    const draft = await createDraft('other-user');
    const campaign = await EmailCampaign.create({
      ownerUid: 'other-user',
      name: 'Not Mine',
      draftId: draft._id,
      status: 'scheduled',
      recipients: [],
    });

    const res = await request(app)
      .delete(`/api/email/schedule/${campaign._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(404);
  });

  test('E50: cancellation loses cleanly when worker claims the campaign first', async () => {
    const draft = await createDraft();
    const campaign = await EmailCampaign.create({ ownerUid: 'test-user-uid', draftId: draft._id, status: 'scheduled', scheduledAt: new Date(Date.now() + 3600000), recipients: [] });
    const claim = jest.spyOn(EmailCampaign, 'findOneAndUpdate').mockResolvedValueOnce(null);
    const res = await request(app).delete(`/api/email/schedule/${campaign._id}`);
    claim.mockRestore();
    expect(res.status).toBe(409);
    expect(mockScheduler.cancelScheduledCampaign).not.toHaveBeenCalled();
  });
});

// ==========================================
// REVIEW, TEST AND CHANGES BEFORE SENDING
// ==========================================

describe('Email review', () => {
  const { processCampaign } = require('../utils/emailCampaignFlow');
  const EmailSuppression = require('../models/EmailSuppression');
  const person = (n, variables = {}) => ({ email: `p${n}@test.com`, variables: { name: `Person ${n}`, ...variables } });
  const post = (url, body) => request(app).post(`/api/email/${url}`).send(body);

  test('nothing is sent or scheduled without a review, or when something changed after it', async () => {
    const draft = await createDraft();
    await createAccount();
    const body = { draftId: String(draft._id), recipients: [person(1)] };
    expect((await post('send', body)).body.error).toBe('Review the emails before sending them.');
    expect((await post('schedule', { ...body, scheduledAt: new Date(Date.now() + 60000) })).status).toBe(400);

    const { review } = (await post('preview', body)).body;
    const refused = async (change) => {
      const res = await post('send', { ...body, review, ...change });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/changed after your review/);
    };
    await refused({ recipients: [person(1), person(2)] });
    await refused({ recipients: [person(1, { name: 'Someone else' })] });
    const second = await createAccount('test-user-uid', { email: 'second@gmail.com', isDefault: false });
    await refused({ accountId: String(second._id) });
    await EmailDraft.updateOne({ _id: draft._id }, { bodyHtml: '<p>Other {{name}}</p>' });
    await refused({});
    expect(await EmailCampaign.countDocuments()).toBe(0);
    expect(mockSendMail).not.toHaveBeenCalled();

    const again = (await post('preview', body)).body.review;
    expect((await post('send', { ...body, review: again })).status).toBe(202);
  });

  test('the review shows exactly the emails that are then sent', async () => {
    const draft = await createDraft('test-user-uid', { subject: 'For {{name}}', bodyHtml: '<p>Hello {{name}} & {{team}}</p>' });
    await createAccount();
    const recipients = [person(1, { name: '<b>Ada</b> "A"', team: "O'Neil & Co" }), person(2, { team: 'B' }), person(3, { team: 'C' }), person(4, { team: 'D' })];
    const preview = (await post('preview', { draftId: String(draft._id), recipients })).body;
    expect(preview).toMatchObject({ from: 'test@gmail.com', total: 4, willSend: 4, skipped: [], missing: [], blank: [], leftToday: 2000 });
    expect(preview.emails).toHaveLength(3);
    const { campaignId } = (await post('send', { draftId: String(draft._id), recipients, review: preview.review })).body;
    await processCampaign(campaignId);
    // Only the personal part of the unsubscribe link is added when it is sent.
    const sent = mockSendMail.mock.calls.map(([m]) => ({ from: m.from, to: m.to, subject: m.subject, html: m.html.replace(/\?token=[^"]+/, '') }));
    expect(sent).toHaveLength(4);
    expect(sent.slice(0, 3)).toEqual(preview.emails);
    expect(sent[0].html).toContain('Hello &lt;b&gt;Ada&lt;/b&gt; &quot;A&quot; & O&#39;Neil &amp; Co');
  });

  test('people who unsubscribed are listed as skipped, and are not emailed', async () => {
    const draft = await createDraft();
    await createAccount();
    await EmailSuppression.create({ ownerUid: 'test-user-uid', email: 'p1@test.com', reason: 'unsubscribed' });
    await EmailSuppression.create({ ownerUid: 'someone-else', email: 'p2@test.com', reason: 'unsubscribed' });
    const body = { draftId: String(draft._id), recipients: [{ ...person(1), email: 'P1@Test.com' }, person(2)] };
    const preview = (await post('preview', body)).body;
    expect(preview).toMatchObject({ total: 2, willSend: 1, skipped: [{ email: 'P1@Test.com', reason: 'unsubscribed' }] });
    expect(preview.emails.map((e) => e.to)).toEqual(['p2@test.com']);
    const { campaignId } = (await post('send', { ...body, review: preview.review })).body;
    await processCampaign(campaignId);
    expect(mockSendMail.mock.calls.map(([m]) => m.to)).toEqual(['p2@test.com']);
    const [row] = (await request(app).get('/api/email/campaigns')).body.campaigns;
    expect(row).toMatchObject({ subject: 'Test Subject', total: 2, sent: 1, skipped: 1, failed: 0, unclear: 0, waiting: 0, senderEmail: 'test@gmail.com' });
    expect(row.recipients).toBeUndefined();
  });

  test('says which variables nobody filled in, and who has an empty one', async () => {
    const draft = await createDraft('test-user-uid', { bodyHtml: '<p>{{name}} {{ Start Date }}</p>' });
    await createAccount();
    const ask = async (recipients) => (await post('preview', { draftId: String(draft._id), recipients })).body;
    expect(await ask([person(1), person(2)])).toMatchObject({ missing: [{ variable: 'start_date', count: 2 }], emails: [] });
    const blank = await ask([person(1, { 'Start Date': 'Monday' }), person(2, { 'Start Date': ' ' })]);
    expect(blank).toMatchObject({ missing: [], blank: [{ variable: 'start_date', count: 1, people: ['p2@test.com'] }] });
    expect(blank.emails[0].html).toContain('<p>Person 1 Monday</p>');
  });

  test('the same person twice, an empty message and other people\'s drafts are refused', async () => {
    const draft = await createDraft();
    await createAccount();
    const twice = await post('preview', { draftId: String(draft._id), recipients: [person(1), { ...person(1), email: 'P1@test.com ' }] });
    expect([twice.status, twice.body.error]).toEqual([400, 'P1@test.com is on the list more than once']);
    const empty = await createDraft('test-user-uid', { bodyHtml: '<div><br>&nbsp;</div>' });
    expect((await post('preview', { draftId: String(empty._id), recipients: [person(1)] })).body.error).toBe('The message is still empty.');
    const theirs = await createDraft('someone-else');
    for (const url of ['preview', 'test', 'send']) expect((await post(url, { draftId: String(theirs._id), recipients: [person(1)] })).status).toBe(404);
  });

  test('a test goes to the sender only and unsubscribes nobody', async () => {
    const draft = await createDraft();
    await createAccount();
    const res = await post('test', { draftId: String(draft._id), recipients: [person(1), person(2)] });
    expect(res.body.to).toBe('test@gmail.com');
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const [mail] = mockSendMail.mock.calls[0];
    expect(mail.to).toBe('test@gmail.com');
    expect(mail.html).toContain('Hello Person 1');
    expect(mail.html).not.toContain('token=');
    expect(await EmailCampaign.countDocuments()).toBe(0);
    mockSendMail.mockRejectedValueOnce(Object.assign(new Error('Invalid login: 535'), { code: 'EAUTH' }));
    const refused = await post('test', { draftId: String(draft._id), recipients: [person(1)] });
    expect([refused.status, refused.body.error]).toEqual([502, expect.stringMatching(/refused the sign-in of test@gmail.com/)]);
  });

  test('a refused sign-in is tried once, not once per person', async () => {
    const draft = await createDraft();
    await createAccount();
    mockSendMail.mockRejectedValue(Object.assign(new Error('Invalid login: 535'), { code: 'EAUTH' }));
    const body = await reviewed({ draftId: String(draft._id), recipients: [person(1), person(2), person(3)] });
    const { campaignId } = (await post('send', body)).body;
    await processCampaign(campaignId);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const campaign = await EmailCampaign.findById(campaignId);
    expect([campaign.status, campaign.failedCount]).toEqual(['failed', 3]);
    expect(campaign.recipients[2].error).toMatch(/Check its app password/);
  });

  test('a scheduled time can be moved, but not to the past, by others, or once sending began', async () => {
    const draft = await createDraft();
    await createAccount();
    const { campaignId } = (await post('schedule', await reviewed({ draftId: String(draft._id), recipients: [person(1)], scheduledAt: new Date(Date.now() + 60000).toISOString() }))).body;
    const move = (scheduledAt, uid = 'test-user-uid') => request(app).put(`/api/email/schedule/${campaignId}`).set('x-test-uid', uid).send({ scheduledAt });
    const later = new Date(Date.now() + 7200000);
    mockScheduler.scheduleCampaign.mockClear();
    expect((await move(new Date(Date.now() - 1000))).status).toBe(400);
    expect((await move('soon')).status).toBe(400);
    expect((await move(later, 'someone-else')).status).toBe(404);
    expect(mockScheduler.scheduleCampaign).not.toHaveBeenCalled();
    expect((await move(later)).status).toBe(200);
    expect(mockScheduler.scheduleCampaign).toHaveBeenCalledWith(campaignId, later);
    // The old job may still fire: its time has not come, so it does nothing.
    await processCampaign(campaignId);
    expect(mockSendMail).not.toHaveBeenCalled();
    await EmailCampaign.updateOne({ _id: campaignId }, { status: 'sending' });
    expect((await move(later)).status).toBe(409);
  });

  test('editing scheduled emails cancels them and gives back the message as it was scheduled', async () => {
    const draft = await createDraft();
    await createAccount();
    const plan = async () => (await post('schedule', await reviewed({ draftId: String(draft._id), recipients: [person(1)], scheduledAt: new Date(Date.now() + 60000).toISOString() }))).body.campaignId;
    const first = await plan();
    expect((await post(`schedule/${first}/edit`)).body.draftId).toBe(String(draft._id));
    expect((await EmailCampaign.findById(first)).status).toBe('cancelled');
    expect((await post(`schedule/${first}/edit`)).status).toBe(409);
    const second = await plan();
    await EmailDraft.updateOne({ _id: draft._id }, { subject: 'Reused for something else' });
    const { draftId } = (await post(`schedule/${second}/edit`)).body;
    expect(draftId).not.toBe(String(draft._id));
    expect((await EmailDraft.findById(draftId)).subject).toBe('Test Subject');
    expect((await request(app).post(`/api/email/schedule/${await plan()}/edit`).set('x-test-uid', 'someone-else')).status).toBe(404);
  });

  test('the email of one person can be read back as it was sent, by its owner only', async () => {
    const draft = await createDraft();
    await createAccount();
    const { campaignId } = (await post('send', await reviewed({ draftId: String(draft._id), recipients: [person(1), person(2)] }))).body;
    await processCampaign(campaignId);
    await EmailDraft.deleteOne({ _id: draft._id });
    const { recipients } = (await request(app).get(`/api/email/campaigns/${campaignId}`)).body.campaign;
    const url = `/api/email/campaigns/${campaignId}/recipients/${recipients[1]._id}`;
    const { email } = (await request(app).get(url)).body;
    expect(email.html).toBe(mockSendMail.mock.calls[1][0].html.replace(/\?token=[^"]+/, ''));
    expect((await request(app).get(url).set('x-test-uid', 'someone-else')).status).toBe(404);
  });

  test('where mail ports are blocked, an app password is refused at once instead of failing for everybody', async () => {
    const old = await createAccount();
    const draft = await EmailDraft.create({ ownerUid: 'test-user-uid', subject: 'Hi', bodyHtml: '<p>Hi</p>' });
    process.env.EMAIL_TRANSPORT = 'gmail_api';
    try {
      const { accounts, appPasswords } = (await request(app).get('/api/email/accounts')).body;
      expect([appPasswords, accounts.find((a) => a.id === String(old._id)).canSend]).toEqual([false, false]);
      const add = await post('accounts', { email: 'new@test.com', authMethod: 'app_password', appPassword: 'x' });
      expect([add.status, add.body.error]).toEqual([400, expect.stringContaining('cannot send with app passwords')]);
      const preview = await post('preview', { draftId: String(draft._id), accountId: String(old._id), recipients: [person(1)] });
      expect([preview.status, preview.body.error]).toEqual([400, expect.stringContaining(old.email)]);
      expect((await post('accounts', { email: 'google@test.com', authMethod: 'oauth2', clientId: 'a', clientSecret: 'b', refreshToken: 'c' })).body.account.canSend).toBe(true);
    } finally { delete process.env.EMAIL_TRANSPORT; }
  });

  test('someone who unsubscribed cannot be put back, a person the owner added can', async () => {
    await EmailSuppression.create({ ownerUid: 'test-user-uid', email: 'gone@test.com', reason: 'unsubscribed' });
    await post('suppressions', { email: 'gone@test.com' });
    await post('suppressions', { email: 'Stop@test.com' });
    const remove = (email) => request(app).delete(`/api/email/suppressions/${encodeURIComponent(email)}`);
    expect((await remove('gone@test.com')).status).toBe(409);
    expect((await remove('stop@test.com')).status).toBe(200);
    const { suppressions } = (await request(app).get('/api/email/suppressions')).body;
    expect(suppressions.map(({ email, reason }) => [email, reason])).toEqual([['gone@test.com', 'unsubscribed']]);
    expect((await post('suppressions', { email: 'a@test.com', reason: 'other' })).status).toBe(400);
  });

  test('a draft keeps the sender and the columns that were chosen, and says when it was last used', async () => {
    const account = await createAccount();
    const { draft } = (await post('drafts', { subject: 'Hi', bodyHtml: '<p>{{name}}</p>', accountId: String(account._id), mapping: { name: 'Full name', 'a.b': 'x', bad: { $gt: 1 } } })).body;
    expect([draft.accountId, draft.mapping]).toEqual([String(account._id), { name: 'Full name' }]);
    const list = async () => (await request(app).get('/api/email/drafts')).body.drafts[0];
    expect((await list()).lastSentAt).toBeNull();
    await post('schedule', { ...await reviewed({ draftId: draft._id, recipients: [person(1), person(2)] }), scheduledAt: new Date(Date.now() + 86400000).toISOString() });
    expect((await list()).lastSentAt).toBeNull(); // planned is not sent
    await EmailSuppression.create({ ownerUid: 'test-user-uid', email: person(2).email, reason: 'unsubscribed' });
    expect((await request(app).get('/api/email/scheduled')).body.campaigns[0]).toMatchObject({ total: 2, skipped: 1 });
    await post('send', await reviewed({ draftId: draft._id, recipients: [person(1)] }));
    expect(new Date((await list()).lastSentAt).getTime()).toBeGreaterThan(Date.now() - 60000);
  });
});

// ==========================================
// EMAIL SEND LOG & CAMPAIGNS
// ==========================================

describe('Email Send Log & Campaigns', () => {
  test('E31: GET /api/email/send-log returns send history', async () => {
    mockSupabaseQuery.data = [
      { id: 'log1', user_id: 'test-user-uid', campaign_id: 'c1', draft_title: 'Email 1', sender_email: 'test@gmail.com', recipient_count: 10, sent_count: 10, failed_count: 0, status: 'sent', sent_at: new Date().toISOString() },
    ];
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .get('/api/email/send-log')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.sendLog).toHaveLength(1);
    expect(res.body.sendLog[0].draft_title).toBe('Email 1');
  });

  test('E32: GET /api/email/send-log/:campaignId returns specific entry', async () => {
    mockSupabaseQuery.data = {
      id: 'log1', user_id: 'test-user-uid', campaign_id: 'c1', draft_title: 'Email 1',
    };
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .get('/api/email/send-log/c1')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.entry).toBeDefined();
    expect(res.body.entry.campaign_id).toBe('c1');
  });

  test('E33: GET /api/email/campaigns lists campaigns', async () => {
    const draft = await createDraft();
    await EmailCampaign.create({
      ownerUid: 'test-user-uid',
      name: 'Campaign 1',
      draftId: draft._id,
      status: 'sent',
      recipients: [{ email: 'a@b.com', status: 'sent' }],
      sentCount: 1,
    });

    const res = await request(app)
      .get('/api/email/campaigns')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.campaigns).toHaveLength(1);
    expect(res.body.campaigns[0].name).toBe('Campaign 1');
  });

  test('E34: GET /api/email/campaigns/:id returns campaign detail', async () => {
    const draft = await createDraft();
    const campaign = await EmailCampaign.create({
      ownerUid: 'test-user-uid',
      name: 'Campaign Detail',
      draftId: draft._id,
      status: 'sent',
      recipients: [{ email: 'a@b.com', status: 'sent', sentAt: new Date() }],
      sentCount: 1,
    });

    const res = await request(app)
      .get(`/api/email/campaigns/${campaign._id}`)
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.campaign).toBeDefined();
    expect(res.body.campaign.name).toBe('Campaign Detail');
  });

  test('E35: GET /api/email/campaigns/:id returns 404 for nonexistent', async () => {
    const res = await request(app)
      .get('/api/email/campaigns/507f1f77bcf86cd799439011')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(404);
  });
});

// ==========================================
// EMAIL TEST SEND
// ==========================================

describe('Email Test Send', () => {
  test('E36: POST /api/email/test sends test email', async () => {
    await createAccount();

    const res = await request(app)
      .post('/api/email/test')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Test email sent');
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  test('E37: POST /api/email/test returns 400 when no account', async () => {
    const res = await request(app)
      .post('/api/email/test')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('email account');
  });
});

// ==========================================
// DEPARTMENTS
// ==========================================

describe('Departments API', () => {
  test('E38: GET /api/user/departments returns departments', async () => {
    mockSupabaseQuery.data = { id: 'test-user-uid', email: 'test@leddger.ai', departments: ['Engineering', 'Sales'] };
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .get('/api/user/departments')
      .set('x-test-uid', 'test-user-uid');

    expect(res.status).toBe(200);
    expect(res.body.departments).toEqual(['Engineering', 'Sales']);
  });

  test('E39: POST /api/user/departments saves departments', async () => {
    mockSupabaseQuery.data = { id: 'test-user-uid', departments: ['Engineering'] };
    mockSupabaseQuery.error = null;

    const res = await request(app)
      .post('/api/user/departments')
      .set('x-test-uid', 'test-user-uid')
      .send({ departments: ['Engineering'] });

    expect(res.status).toBe(200);
    expect(res.body.departments).toEqual(['Engineering']);
  });

  test('E40: POST /api/user/departments returns 400 for non-array', async () => {
    const res = await request(app)
      .post('/api/user/departments')
      .set('x-test-uid', 'test-user-uid')
      .send({ departments: 'not-an-array' });

    expect(res.status).toBe(400);
  });
});
