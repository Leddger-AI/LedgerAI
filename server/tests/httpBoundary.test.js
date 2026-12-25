/**
 * Browser-facing HTTP rules: cross-origin methods and request size limits.
 * Supertest never sends a preflight by itself, so these are checked directly.
 */
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

jest.mock('../supabaseClient', () => ({ from: jest.fn() }));
jest.mock('../middleware/auth', () => jest.fn((req, res, next) => {
  if (!req.headers.authorization) return res.status(401).json({ error: 'Unauthorized' });
  req.user = { uid: 'boundary-user', email: 'boundary@example.invalid' };
  return next();
}));

const auth = { Authorization: 'Bearer test' };
let mongo;
let app;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = require('../index.js');
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const sheetWithCells = count => ([{
  name: 'Sheet1',
  celldata: Array.from({ length: count }, (_, i) => ({
    r: Math.floor(i / 10), c: i % 10, v: { v: `cell value ${i}`, m: `cell value ${i}`, ct: { fa: 'General', t: 'g' } },
  })),
}]);

test('the browser preflight allows every method the API has a route for', async () => {
  const used = new Set();
  for (const layer of app.router.stack) {
    if (layer.route) Object.keys(layer.route.methods).forEach(m => used.add(m.toUpperCase()));
  }
  expect(used).toContain('PATCH');

  const res = await request(app)
    .options('/api/candidates/1')
    .set('Origin', 'https://app.example.invalid')
    .set('Access-Control-Request-Method', 'PATCH');
  const allowed = res.headers['access-control-allow-methods'].split(',').map(m => m.trim());
  expect([...used].filter(m => !allowed.includes(m))).toEqual([]);
});

test('a 5,000-cell spreadsheet saves and loads back complete', async () => {
  const sheets = sheetWithCells(5000);
  const saved = await request(app).post('/api/spreadsheets').set(auth).send({ name: 'Large', sheets });
  expect(saved.status).toBe(200);
  const loaded = await request(app).get(`/api/spreadsheets/${saved.body.spreadsheet._id}`).set(auth);
  expect(loaded.body.spreadsheet.sheets[0].celldata).toHaveLength(5000);
});

test('a full 500-recipient campaign is not rejected for its size', async () => {
  const recipients = Array.from({ length: 500 }, (_, i) => ({
    email: `person${i}@example.invalid`,
    variables: { name: `Person ${i}`, role: 'Engineer', notes: 'x'.repeat(200) },
  }));
  const res = await request(app).post('/api/email/send').set(auth).send({ draftId: 'none', recipients });
  expect(res.status).not.toBe(413);
  expect(res.body.error).toBeDefined();
});

test('a body over the limit gets a JSON error the page can show', async () => {
  const res = await request(app).post('/api/spreadsheets').set(auth)
    .send({ name: 'Huge', sheets: [{ note: 'x'.repeat(11 * 1024 * 1024) }] });
  expect(res.status).toBe(413);
  expect(res.body.error).toMatch(/too large/i);
});

test('public and signed-out requests keep the small limit', async () => {
  const big = { data: 'x'.repeat(200 * 1024) };
  const form = await request(app).post('/api/forms/00000000-0000-4000-8000-000000000000/submit').send(big);
  expect(form.status).toBe(413);
  expect(form.body.error).toMatch(/too large/i);
  // Signed out: refused before the large body is read.
  const sheet = await request(app).post('/api/spreadsheets').send(big);
  expect(sheet.status).toBe(401);
});

test('malformed JSON gets a JSON error', async () => {
  const res = await request(app).post('/api/spreadsheets').set(auth)
    .set('Content-Type', 'application/json').send('{"name":');
  expect(res.status).toBe(400);
  expect(res.body.error).toBeDefined();
});

test('the data export lists connected accounts without their credentials', async () => {
  const EmailAccount = require('../models/EmailAccount');
  const GoogleDriveToken = require('../models/GoogleDriveToken');
  const { encrypt } = require('../utils/crypto');
  const secrets = ['app-pass', 'mail-refresh', 'client-secret', 'drive-access', 'drive-refresh'].map(encrypt);
  await EmailAccount.create({
    ownerUid: 'boundary-user', email: 'sender@example.invalid', authMethod: 'app_password',
    appPassword: secrets[0], refreshToken: secrets[1], clientSecret: secrets[2],
  });
  await GoogleDriveToken.create({
    ownerUid: 'boundary-user', googleEmail: 'drive@example.invalid', accessToken: secrets[3], refreshToken: secrets[4],
  });

  const res = await request(app).get('/api/user/export').set(auth);
  expect(res.status).toBe(200);
  expect(res.body.data.emailAccounts[0].email).toBe('sender@example.invalid');
  expect(res.body.data.googleDriveTokens[0].googleEmail).toBe('drive@example.invalid');
  for (const secret of secrets) expect(res.text).not.toContain(secret.encrypted);
});

test('an email account cannot be saved or edited to point at an internal server', async () => {
  const body = { email: 'mail@example.invalid', authMethod: 'app_password', appPassword: 'pw' };
  const refused = await request(app).post('/api/email/accounts').set(auth).send({ ...body, smtpHost: '127.0.0.1' });
  expect(refused.status).toBe(400);
  expect(refused.body.error).toMatch(/not allowed/i);

  const saved = await request(app).post('/api/email/accounts').set(auth).send(body);
  expect(saved.status).toBe(201);
  const edit = `/api/email/accounts/${saved.body.account.id}`;
  expect((await request(app).put(edit).set(auth).send({ smtpHost: 'localhost' })).status).toBe(400);
  expect((await request(app).put(edit).set(auth).send({ smtpPort: 27017 })).status).toBe(400);
  expect((await request(app).put(edit).set(auth).send({ smtpHost: 'smtp.example.com', smtpPort: 465 })).status).toBe(200);
});

test('no answer can run, be framed, or say what the server is built with', async () => {
  for (const res of [await request(app).get('/api/awake'), await request(app).get('/api/no-such-address'), await request(app).get('/api/projects')]) {
    expect(res.headers).toMatchObject({
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    });
    expect(res.headers['x-powered-by']).toBeUndefined();
  }
});

test('an unknown address and a broken one answer with data, not with a page', async () => {
  const unknown = await request(app).get('/api/no-such-address');
  expect([unknown.status, unknown.body]).toEqual([404, { error: 'This address does not exist.' }]);
  const broken = await request(app).get('/api/drafts/%E0%A4%A').set(auth);
  expect([broken.status, broken.body]).toEqual([400, { error: 'The request could not be read.' }]);
});
