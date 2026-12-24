/**
 * Importing Google Calendar, through the real API and the real Supabase client.
 * Only the outside services are stand-ins.
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const { startFakeGoogle, setGoogle, googleState } = require('../../e2e/fakeGoogle.cjs');

const DAY = 86_400_000;
const at = (days, minutes = 0) => new Date(Date.now() + days * DAY + minutes * 60_000).toISOString();
const EMAIL = 'owner@e2e.test'; // accounts the Supabase stand-in knows
const USER_ID = '11111111-1111-4111-8111-111111111111';
const signedIn = email => ({ Authorization: `Bearer x.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.x` });
const me = signedIn(EMAIL);
const someoneElse = signedIn('other@e2e.test');

let app, mongo, supabaseProcess, googleServer, supabaseUrl;
let calendarSync, CalendarConnection;

// In its own process: it is an ES module, which Jest cannot load here.
async function startSupabase() {
  const file = path.join(__dirname, '../../e2e/fakeSupabase.mjs');
  supabaseProcess = spawn(process.execPath, ['--input-type=module', '-e',
    `import { startFakeSupabase } from ${JSON.stringify(file)}; console.log((await startFakeSupabase(0)).address().port);`]);
  const port = await new Promise((resolve, reject) => {
    supabaseProcess.stdout.once('data', data => resolve(String(data).trim()));
    supabaseProcess.stderr.once('data', data => reject(new Error(String(data))));
  });
  supabaseUrl = `http://127.0.0.1:${port}`;
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await startSupabase();
  googleServer = await startFakeGoogle(0);
  Object.assign(process.env, {
    SUPABASE_URL: supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: 'service', TEST_GOOGLE_URL: `http://127.0.0.1:${googleServer.address().port}`,
    GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret', FRONTEND_URL: 'https://app.example.invalid',
  });
  await mongoose.connect(mongo.getUri());
  app = require('../index.js');
  calendarSync = require('../utils/calendarSync');
  CalendarConnection = require('../models/CalendarConnection');
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
  supabaseProcess.kill();
  googleServer.close();
});

beforeEach(async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map(collection => collection.deleteMany({})));
  for (const table of ['meetings', 'alerts', 'otp_challenges']) await fetch(`${supabaseUrl}/rest/v1/${table}?user_id=eq.${USER_ID}`, { method: 'DELETE' });
  setGoogle({ reset: true });
});

const send = (method, url, body, as = me) => request(app)[method](`/api${url}`).set(as).send(body);
const ok = async (...args) => {
  const res = await send(...args);
  if (res.status >= 300) throw new Error(`${args[0]} ${args[1]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const meetings = async () => (await ok('get', '/meetings')).meetings;
const alerts = async () => (await ok('get', '/alerts')).alerts;
const addProject = name => ok('post', '/projects', { name, code: name.slice(0, 3) });

describe('Google Calendar', () => {
  const guests = (...emails) => emails.map((email, i) => ({ email, responseStatus: 'accepted', ...(i === 0 && { self: true }) }));
  const event = (id, more = {}) => ({
    id, status: 'confirmed', summary: `Event ${id}`,
    start: { dateTime: at(-1) }, end: { dateTime: at(-1, 60) }, attendees: guests('me@example.invalid', 'ada@example.invalid'), ...more,
  });
  const state = async () => new URL((await ok('get', '/google-calendar/auth')).authUrl).searchParams.get('state');
  const connect = async () => ok('post', '/google-calendar/connect', { code: 'fake-code', state: await state() });
  const sync = () => ok('post', '/google-calendar/sync');

  test('asks for read-only access, and keeps tokens encrypted and out of the export', async () => {
    const { authUrl } = await ok('get', '/google-calendar/auth');
    expect(new URL(authUrl).searchParams.get('scope').split(' ')).toEqual(['https://www.googleapis.com/auth/calendar.events.readonly', 'https://www.googleapis.com/auth/userinfo.email']);
    await connect();
    expect(await ok('get', '/google-calendar/status')).toMatchObject({ connected: true, email: 'calendar@example.invalid' });
    const saved = await CalendarConnection.findOne({ ownerUid: USER_ID }).lean();
    expect(JSON.stringify(saved)).not.toMatch(/fake-(refresh|access)/);
    const dump = await ok('get', '/user/export');
    expect(dump.data.calendarConnections[0].googleEmail).toBe('calendar@example.invalid');
    expect(dump.data.calendarConnections[0]).not.toHaveProperty('refreshToken');
  });

  test('only the person who started it can finish connecting', async () => {
    const mine = await state();
    const theirs = await send('post', '/google-calendar/connect', { code: 'fake-code', state: mine }, someoneElse);
    expect(theirs.status).toBe(400);
    const { signDriveState } = require('../utils/googleDriveOAuth');
    expect((await send('post', '/google-calendar/connect', { code: 'fake-code', state: signDriveState(USER_ID) })).status).toBe(400);
    expect(await CalendarConnection.countDocuments()).toBe(0);
    const back = await request(app).get('/api/google-calendar/callback').query({ code: 'a&b', state: mine });
    expect(back.headers.location).toBe(`https://app.example.invalid/dashboard/settings/integrations#calendar_grant=a%26b&calendar_state=${mine}`);
  });

  test('connecting without ticking the calendar box is explained', async () => {
    setGoogle({ scope: 'openid' });
    const res = await send('post', '/google-calendar/connect', { code: 'fake-code', state: await state() });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Tick the calendar box/);
  });

  test('imports meetings once, counts person-hours, and leaves out what is not a meeting', async () => {
    setGoogle({ pageSize: 2, events: [
      event('real'),
      event('solo', { attendees: undefined }),
      event('allday', { start: { date: '2026-12-20' }, end: { date: '2026-12-21' } }),
      event('declined', { attendees: [{ email: 'me@example.invalid', self: true, responseStatus: 'declined' }, { email: 'ada@example.invalid' }] }),
      event('nobody-came', { attendees: [{ email: 'me@example.invalid', self: true }, { email: 'ada@example.invalid', responseStatus: 'declined' }] }),
      event('room', { attendees: [...guests('me@example.invalid', 'ada@example.invalid'), { email: 'room@example.invalid', resource: true }] }),
      event('hidden-guests', { attendees: guests('me@example.invalid'), organizer: { email: 'ada@example.invalid' } }),
      event('too-old', { start: { dateTime: at(-200) }, end: { dateTime: at(-200, 60) } }),
    ] });
    await connect();
    expect(await sync()).toEqual({ added: 3, updated: 0, removed: 0 });
    expect(await sync()).toEqual({ added: 0, updated: 0, removed: 0 });
    const list = await meetings();
    expect(list.map(meeting => meeting.calendar_event_id).sort()).toEqual(['hidden-guests', 'real', 'room']);
    expect(list.map(meeting => meeting.personHours)).toEqual([2, 2, 2]); // one hour x two people
    expect(googleState().lists.at(-1)).toMatchObject({ syncToken: expect.any(String) });
  });

  test('meetings go to the person\'s own projects, and an answer covers later repeats', async () => {
    await addProject('Apollo');
    await addProject('Zephyr');
    setGoogle({ events: [event('named', { summary: 'Apollo planning' }), event('unclear', { summary: 'Weekly catch-up' })] });
    await connect();
    await sync();
    const byEvent = async id => (await meetings()).find(meeting => meeting.calendar_event_id === id);
    expect(await byEvent('named')).toMatchObject({ ai_project: 'Apollo', requires_human_review: false });
    expect(await byEvent('unclear')).toMatchObject({ ai_project: 'Unattributed', requires_human_review: true });
    await ok('put', `/meetings/${(await byEvent('unclear')).id}/attribution`, { aiProject: 'Zephyr' });
    setGoogle({ events: [event('next', { summary: 'Weekly catch-up' })] });
    await sync();
    expect(await byEvent('next')).toMatchObject({ ai_project: 'Zephyr', requires_human_review: false });
    expect(googleState().aiRequests).toEqual([]); // importing sends nothing to an AI service
  });

  test('imported time counts against the project\'s hours, with one alert', async () => {
    await addProject('Apollo');
    await ok('post', '/budgets', { project: 'Apollo', monthlyHours: 2 });
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15, 12));
    const thisMonth = { start: { dateTime: start.toISOString() }, end: { dateTime: new Date(+start + 3_600_000).toISOString() } };
    setGoogle({ events: [event('a', { summary: 'Apollo review', ...thisMonth })] });
    await connect();
    await sync();
    expect((await ok('get', '/budgets/overview')).rows).toEqual([expect.objectContaining({ project: 'Apollo', usedHours: 2, pct: 100 })]);
    setGoogle({ events: [event('a', { summary: 'Apollo review again', ...thisMonth })] });
    await sync();
    expect((await alerts()).map(alert => alert.type)).toEqual(['budget_exceeded']);
  });

  test('changes and cancellations arrive; the person\'s own project choice stays', async () => {
    await addProject('Alpha');
    setGoogle({ events: [event('kept'), event('cancelled'), event('series_20261201T100000Z'), event('series_20261208T100000Z')] });
    await connect();
    await sync();
    const kept = (await meetings()).find(meeting => meeting.calendar_event_id === 'kept');
    await ok('put', `/meetings/${kept.id}/attribution`, { aiProject: 'Alpha' });

    setGoogle({ events: [
      event('kept', { summary: 'Renamed', end: { dateTime: at(-1, 120) } }),
      { id: 'cancelled', status: 'cancelled' }, { id: 'series', status: 'cancelled' },
    ] });
    expect(await sync()).toEqual({ added: 0, updated: 1, removed: 3 });
    const list = await meetings();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: kept.id, title: 'Renamed', ai_project: 'Alpha', personHours: 4 });
  });

  test('more meetings than one database page are all imported and listed', async () => {
    setGoogle({ events: Array.from({ length: 1234 }, (_, i) => event(`many-${i}`)) });
    await connect();
    expect(await sync()).toMatchObject({ added: 1234 });
    expect(new Set((await meetings()).map(meeting => meeting.id)).size).toBe(1234);
    await CalendarConnection.updateOne({}, { syncToken: null });
    expect(await sync()).toEqual({ added: 0, updated: 0, removed: 0 });
  });

  test('when Google forgets the bookmark, a full sync removes what is gone', async () => {
    setGoogle({ events: [event('a'), event('b')] });
    await connect();
    await sync();
    googleState().events.delete('a');
    setGoogle({ oldestToken: 99, version: 99 });
    expect(await sync()).toEqual({ added: 0, updated: 0, removed: 1 });
    expect((await meetings()).map(meeting => meeting.calendar_event_id)).toEqual(['b']);
  });

  test('a calendar meeting deleted here does not come back', async () => {
    setGoogle({ events: [event('private')] });
    await connect();
    await sync();
    const [{ id }] = await meetings();
    await ok('delete', `/meetings/${id}`);
    await CalendarConnection.updateOne({}, { syncToken: null });
    await sync();
    expect(await meetings()).toEqual([]);
  });

  test('two syncs at once do not make duplicates', async () => {
    setGoogle({ events: [event('a'), event('b')] });
    await connect();
    const results = await Promise.all([1, 2, 3].map(() => calendarSync.syncCalendar(USER_ID)));
    expect(results.filter(result => result.ok)).toHaveLength(1);
    expect(await meetings()).toHaveLength(2);
  });

  test('a lost permission asks to reconnect with one alert, and reconnecting clears it', async () => {
    setGoogle({ events: [event('a')] });
    await connect();
    await sync();
    setGoogle({ tokenError: 'invalid_grant' });
    await CalendarConnection.updateOne({}, { tokenExpiry: new Date(0) });
    expect((await send('post', '/google-calendar/sync')).status).toBe(409);
    await send('post', '/google-calendar/sync');
    expect((await alerts()).map(alert => [alert.title, alert.resolved])).toEqual([['Google Calendar is not updating', false]]);
    expect(await ok('get', '/google-calendar/status')).toMatchObject({ needsReconnect: true });
    setGoogle({ tokenError: null });
    await connect();
    await sync();
    expect((await alerts()).map(alert => alert.resolved)).toEqual([true]);
    expect(await meetings()).toHaveLength(1);
  });

  test('a short outage raises no alert until the third failure, and loses no changes', async () => {
    await connect();
    await sync();
    setGoogle({ calendarStatus: 503, events: [event('late')] });
    for (const expected of [0, 0, 1]) {
      expect((await send('post', '/google-calendar/sync')).status).toBe(502);
      expect(await alerts()).toHaveLength(expected);
    }
    setGoogle({ calendarStatus: 200 });
    expect(await sync()).toMatchObject({ added: 1 });
  });

  test('disconnecting withdraws access and keeps the meetings; another account does not delete them', async () => {
    setGoogle({ events: [event('a')] });
    await connect();
    await sync();
    await ok('delete', '/google-calendar');
    expect(googleState().revoked).toEqual(['fake-refresh']);
    expect(await ok('get', '/google-calendar/status')).toMatchObject({ connected: false });
    setGoogle({ reset: true });
    setGoogle({ email: 'other@example.invalid', events: [event('z')] });
    await connect();
    await sync();
    expect((await meetings()).map(meeting => meeting.calendar_event_id).sort()).toEqual(['a', 'z']);
  });

  test('deleting my data withdraws access at Google first, then leaves nothing behind', async () => {
    const { encrypt } = require('../utils/crypto');
    const revokeDrive = jest.spyOn(require('googleapis').google.auth.OAuth2.prototype, 'revokeToken').mockResolvedValue({});
    await mongoose.model('GoogleDriveToken').create({ ownerUid: USER_ID, googleEmail: 'd@example.invalid', accessToken: encrypt('drive-access'), refreshToken: encrypt('drive-refresh') });
    setGoogle({ events: [event('a'), event('b')] });
    await connect();
    await sync();
    await ok('delete', `/meetings/${(await meetings())[0].id}`);
    await addProject('Alpha');
    await ok('post', '/team-members', { name: 'Ada' });
    await mongoose.model('Interview').create({ ownerUid: USER_ID, candidateName: 'Asha', scheduledAt: new Date(), meetingUrl: 'https://meet.example.invalid/a' });
    await mongoose.model('KnowledgeDocument').create({ ownerUid: USER_ID, document_id: 'd1', source_type: 'file', file_name: 'notes.txt' });
    const dump = (await ok('get', '/user/export')).data;
    expect([dump.projects, dump.teamMembers, dump.interviews, dump.knowledgeDocuments].map(list => list.length)).toEqual([1, 1, 1, 1]);

    const { otp } = await require('../utils/otp').createOtpChallenge(USER_ID, 'delete_data');
    await ok('delete', '/user/data', { confirmEmail: EMAIL, otp });
    expect(googleState().revoked).toEqual(['fake-refresh']);
    expect(revokeDrive).toHaveBeenCalledWith('drive-access');
    revokeDrive.mockRestore();
    expect(await meetings()).toEqual([]);
    // Every collection, so one added later cannot be forgotten.
    const left = [];
    for (const model of Object.values(mongoose.models)) {
      for (const key of ['ownerUid', 'submitterUid', 'firebaseUid']) {
        if (model.schema.path(key) && await model.countDocuments({ [key]: USER_ID })) left.push(model.modelName);
      }
    }
    // Records that the deletion happened is all that may be written afterwards.
    expect(left.filter(name => name !== 'AuditLog')).toEqual([]);
  });
});

describe('Reviewing meetings', () => {
  const now = new Date().toISOString();
  // 60 minutes, 10 people: 10 person-hours
  const add = (title, more = {}) => ok('post', '/meetings', {
    title, startTime: now, endTime: now, durationMinutes: 60, attendees: Array.from({ length: 10 }, (_, i) => ({ name: `P${i}` })), requiresHumanReview: true, ...more,
  }).then(({ meeting }) => meeting.id);
  const used = async () => Object.fromEntries((await ok('get', '/budgets/overview')).rows.map(r => [r.project, r.usedHours]));
  const one = async () => (await meetings())[0];

  test('a split gives each project its share, everywhere', async () => {
    const id = await add('Planning');
    for (const [project, monthlyHours] of [['Alpha', 100], ['Beta', 4]]) await ok('post', '/budgets', { project, monthlyHours });
    await ok('post', `/meetings/${id}/split`, { parts: [{ aiProject: 'Alpha', pct: 60 }, { aiProject: 'Beta', pct: 40 }] });
    expect(await used()).toEqual({ Alpha: 6, Beta: 4 });
    expect(await one()).toMatchObject({ requires_human_review: false, split: [{ aiProject: 'Alpha', pct: 60 }, { aiProject: 'Beta', pct: 40 }] });
    // Beta is the smaller part, and is over its budget.
    expect((await alerts()).map(a => a.title)).toEqual([expect.stringMatching(/^Time budget 100%: Beta/)]);
    const { rows } = await ok('get', '/export?scope=meetings&format=json');
    expect(rows[0].Project).toBe('Alpha 60% / Beta 40%');
  });

  test('choosing one project replaces the split, and checks its budget', async () => {
    const id = await add('Planning');
    await ok('post', '/budgets', { project: 'Gamma', monthlyHours: 12 });
    await ok('post', `/meetings/${id}/split`, { parts: [{ aiProject: 'Alpha', pct: 60 }, { aiProject: 'Beta', pct: 40 }] });
    await ok('put', `/meetings/${id}/attribution`, { aiProject: 'Gamma' });
    expect(await used()).toEqual({ Gamma: 10 });
    expect((await one()).split).toBeNull();
    expect((await alerts()).map(a => a.title)).toEqual([expect.stringMatching(/^Time budget 80%: Gamma/)]);
  });

  test('a decision can be undone', async () => {
    const id = await add('Planning');
    await ok('post', '/budgets', { project: 'Alpha', monthlyHours: 5 });
    await ok('put', `/meetings/${id}/attribution`, { aiProject: 'Beta' });
    expect((await one()).requires_human_review).toBe(false);
    await ok('put', `/meetings/${id}/attribution`, { aiProject: 'Alpha', requiresHumanReview: true });
    expect(await one()).toMatchObject({ requires_human_review: true, ai_project: 'Alpha' });
    expect(await alerts()).toEqual([]); // putting it back is not a decision
  });

  test('a split needs different projects, and nobody else can change a meeting', async () => {
    const id = await add('Planning');
    const parts = [{ aiProject: 'Alpha', pct: 50 }, { aiProject: 'Alpha', pct: 50 }];
    expect((await send('post', `/meetings/${id}/split`, { parts })).status).toBe(400);
    const other = await request(app).put(`/api/meetings/${id}/attribution`).set(someoneElse).send({ aiProject: 'Mine' });
    expect(other.status).toBe(404);
    expect(await one()).toMatchObject({ requires_human_review: true, split: null });
  });

  test('a resolved alert can be opened again', async () => {
    const { alert } = await ok('post', '/alerts', { title: 'Check this' });
    await ok('put', `/alerts/${alert.id}/resolve`);
    expect((await alerts())[0].resolved).toBe(true);
    await ok('put', `/alerts/${alert.id}/resolve`, { resolved: false });
    expect((await alerts())[0].resolved).toBe(false);
  });
});
