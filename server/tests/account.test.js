/**
 * Settings, the download of everything, deletion, and connections: through the
 * real API. Only the outside services are stand-ins.
 */
const mongoose = require('mongoose');
const { setGoogle, googleState } = require('../../e2e/fakeGoogle.cjs');
const { EMAIL, USER_ID, someoneElse, useRealApi, getApp, send, ok, insert } = require('./realApi');
const request = require('supertest');

useRealApi();
const SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const model = (name) => mongoose.model(name);
const code = async (action) => (await require('../utils/otp').createOtpChallenge(USER_ID, action)).otp;

describe('How sure a suggestion has to be', () => {
  const add = (body = {}) => ok('post', '/meetings', { title: 'Launch party', durationMinutes: 30, attendees: [{}, {}], ...body }).then((r) => r.meeting);

  test('the choice is kept, and decides which meetings wait for an answer', async () => {
    expect(await ok('get', '/user/settings')).toEqual({ reviewBelow: 70, serverHasAiKey: false });
    await ok('post', '/projects', { name: 'Website launch', code: 'WEB' });
    expect(await add()).toMatchObject({ ai_project: 'Website launch', ai_confidence: 56, requires_human_review: true });
    await ok('put', '/user/settings', { reviewBelow: 30 });
    expect((await add()).requires_human_review).toBe(false);
    expect((await ok('get', '/user/settings')).reviewBelow).toBe(30);
    expect((await send('get', '/user/settings', undefined, someoneElse)).body.reviewBelow).toBe(70);
  });

  test('only a whole number from 30 to 90 is accepted', async () => {
    for (const reviewBelow of [29, 91, 50.5, '70', null]) expect((await send('put', '/user/settings', { reviewBelow })).status).toBe(400);
  });
});

describe('Testing an AI key', () => {
  const testKey = (key) => request(getApp()).post('/api/ai/test-key').set({ Authorization: `Bearer x.${Buffer.from(JSON.stringify({ email: EMAIL })).toString('base64url')}.x`, ...(key && { 'X-Gemini-Api-Key': key }) });

  test('says whether Google accepts it, has a limit, or did not answer', async () => {
    expect((await testKey('good')).body).toEqual({ ok: true, model: expect.stringContaining('gemini') });
    for (const [status, words] of [[400, 'does not accept'], [403, 'does not accept'], [429, 'reached its limit'], [500, 'not tested']]) {
      setGoogle({ aiKeyStatus: status });
      expect((await testKey('bad')).body).toEqual({ ok: false, reason: expect.stringContaining(words) });
    }
    expect((await testKey()).status).toBe(400);
  });
});

describe('Sending with Google', () => {
  const connect = async () => {
    const state = new URL((await ok('get', '/email/google/auth')).authUrl).searchParams.get('state');
    return send('post', '/email/google/connect', { code: 'c', state });
  };

  test('the address is connected, sends a test to itself, and shows how that went', async () => {
    setGoogle({ scope: SEND_SCOPE, email: 'me@example.invalid' });
    const { id } = (await connect()).body;
    const account = async () => (await ok('get', '/email/accounts')).accounts[0];
    expect(await account()).toMatchObject({ id, email: 'me@example.invalid', google: true, isDefault: true, canSend: true, checkedAt: null });

    await ok('post', `/email/accounts/${id}/test`);
    expect(googleState().sent).toHaveLength(1);
    expect(googleState().sent[0]).toMatch(/^To: me@example\.invalid/m);
    expect(await account()).toMatchObject({ checkedAt: expect.any(String), checkError: null });

    setGoogle({ tokenError: 'invalid_grant' });
    const failed = await send('post', `/email/accounts/${id}/test`);
    expect([failed.status, failed.body.error]).toEqual([502, expect.stringContaining('Connect the address again')]);
    expect((await account()).checkError).toContain('Connect the address again');
    // The saved permission is encrypted.
    expect(JSON.stringify(await model('EmailAccount').find().lean())).not.toContain('fake-refresh');
  });

  test('connecting again keeps one account; other people and other connections cannot use the answer', async () => {
    setGoogle({ scope: SEND_SCOPE, email: 'me@example.invalid' });
    await connect();
    await connect();
    expect(await model('EmailAccount').countDocuments()).toBe(1);
    const state = new URL((await ok('get', '/email/google/auth')).authUrl).searchParams.get('state');
    expect((await send('post', '/email/google/connect', { code: 'c', state }, someoneElse)).status).toBe(400);
    expect((await send('post', '/google-calendar/connect', { code: 'c', state })).status).toBe(400);
    const back = await request(getApp()).get(`/api/google-calendar/callback?code=c&state=${encodeURIComponent(state)}`);
    expect(back.headers.location).toContain('/dashboard/settings/email#sender_grant=c');
    setGoogle({ scope: 'https://www.googleapis.com/auth/userinfo.email' });
    expect((await connect()).body.error).toContain('Tick the box');
  });
});

describe('Google Drive', () => {
  test('the status comes from Google, not from what was saved once', async () => {
    const { encrypt } = require('../utils/crypto');
    const status = () => ok('get', '/google-drive/status');
    expect(await status()).toEqual({ available: true, connected: false });
    await model('GoogleDriveToken').create({ ownerUid: USER_ID, accessToken: encrypt('a'), refreshToken: encrypt('r'), tokenExpiry: new Date(Date.now() + 3_600_000), lastSavedAt: new Date(0) });
    expect(await status()).toMatchObject({ connected: true, email: 'drive@example.invalid', lastSavedAt: '1970-01-01T00:00:00.000Z' });
    setGoogle({ driveStatus: 401 });
    expect(await status()).toMatchObject({ connected: true, needsReconnect: true });
    setGoogle({ driveStatus: 503 });
    expect(await status()).toMatchObject({ connected: true, unchecked: true });
  });
});

describe('The download and the deletion', () => {
  test('hold the same parts: every collection with an owner is in both, and no secret is in the file', async () => {
    const { COLLECTIONS } = require('../utils/userData');
    const listed = new Set(COLLECTIONS.map(({ name }) => name));
    const owned = Object.values(mongoose.models).filter((m) => m.schema.path('ownerUid')).map((m) => m.modelName);
    expect(owned.filter((name) => !listed.has(name))).toEqual([]);

    await model('EmailAccount').create({ ownerUid: USER_ID, email: 'a@example.invalid', authMethod: 'app_password', appPassword: 'top-secret' });
    await model('UserSettings').create({ ownerUid: USER_ID, reviewBelow: 40 });
    await model('RecruiterSubmission').create({ code: 'X', ownerUid: 'someone', submitterUid: USER_ID, wrappedKey: 'k', iv: 'i', ciphertext: 't' });
    const file = await ok('get', '/user/export');
    expect(file.missing).toBeUndefined();
    expect([file.data.emailAccounts.length, file.data.settings[0].reviewBelow, file.data.applicationsSent.length]).toEqual([1, 40, 1]);
    expect(JSON.stringify(file)).not.toContain('top-secret');
  });

  test('more than one database page is in the file', async () => {
    for (let i = 0; i < 1003; i += 100) await Promise.all(Array.from({ length: Math.min(100, 1003 - i) }, () => insert('alerts', { title: 'x' })));
    expect((await ok('get', '/user/export')).data.alerts).toHaveLength(1003);
  });

  test('a part that could not be read or deleted is named, and the account stays', async () => {
    const Project = model('Project');
    const read = jest.spyOn(Project, 'find').mockImplementation(() => ({ lean: () => Promise.reject(new Error('down')) }));
    expect((await ok('get', '/user/export')).missing).toEqual(['projects']);
    read.mockRestore();

    const remove = jest.spyOn(Project, 'deleteMany').mockRejectedValue(new Error('down'));
    const removeUser = jest.spyOn(require('../supabaseClient').auth.admin, 'deleteUser').mockResolvedValue({ error: null });
    const res = await send('delete', '/user/account', { confirmEmail: EMAIL, otp: await code('delete_account') });
    expect([res.status, res.body.failed]).toEqual([500, ['projects']]);
    expect(removeUser).not.toHaveBeenCalled();
    remove.mockRestore();
    await ok('delete', '/user/account', { confirmEmail: EMAIL, otp: await code('delete_account') });
    expect(removeUser).toHaveBeenCalledWith(USER_ID);
    removeUser.mockRestore();
  });
});
