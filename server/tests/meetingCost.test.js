/**
 * Meeting cost, projects, alerts and Google Calendar, through the real API and
 * the real Supabase client. Only the outside services are stand-ins.
 */
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const { startFakeSupabase, USER_ID, TOKEN, ACCOUNTS } = require('../../e2e/fakeSupabase.cjs');
const { startFakeGoogle, setGoogle, googleState } = require('../../e2e/fakeGoogle.cjs');

const DAY = 86_400_000;
const at = (days, minutes = 0) => new Date(Date.now() + days * DAY + minutes * 60_000).toISOString();
const me = { Authorization: `Bearer ${TOKEN}` };
const someoneElse = { Authorization: `Bearer ${ACCOUNTS.layout.token}` };

let app, mongo, supabaseServer, googleServer, supabaseUrl;
let calendarSync, meetingCost, CalendarConnection;

beforeAll(async () => {
  // One after the other: started together, they can be given the same port.
  mongo = await MongoMemoryServer.create();
  supabaseServer = await startFakeSupabase(0);
  googleServer = await startFakeGoogle(0);
  supabaseUrl = `http://127.0.0.1:${supabaseServer.address().port}`;
  Object.assign(process.env, {
    SUPABASE_URL: supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: 'service', TEST_GOOGLE_URL: `http://127.0.0.1:${googleServer.address().port}`,
    GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret', FRONTEND_URL: 'https://app.example.invalid',
  });
  await mongoose.connect(mongo.getUri());
  app = require('../index.js');
  calendarSync = require('../utils/calendarSync');
  meetingCost = require('../utils/meetingCost');
  CalendarConnection = require('../models/CalendarConnection');
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
  supabaseServer.close();
  googleServer.close();
});

beforeEach(async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map(collection => collection.deleteMany({})));
  for (const userId of [USER_ID, ACCOUNTS.layout.id]) {
    await fetch(`${supabaseUrl}/__reset`, { method: 'POST', body: JSON.stringify({ userId, tables: {} }) });
  }
  setGoogle({ reset: true });
  delete process.env.GEMINI_API_KEY;
});

const send = (method, path, body, as = me) => request(app)[method](`/api${path}`).set(as).send(body);
const ok = async (...args) => {
  const res = await send(...args);
  if (res.status >= 300) throw new Error(`${args[0]} ${args[1]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const meetings = async () => (await ok('get', '/meetings')).meetings;
const alerts = async () => (await ok('get', '/alerts')).alerts;
const addProject = (name, more = {}) => ok('post', '/projects', { name, ...more });
const addMeeting = (more = {}) => ok('post', '/meetings', { title: 'Planning', startTime: at(0, -60), durationMinutes: 60, attendees: [{ name: 'A' }], ...more }).then(body => body.meeting);

describe('cost', () => {
  test('is hours times the sum of each person\'s rate', async () => {
    await ok('put', '/meeting-settings', { defaultHourlyRate: 60 });
    await ok('post', '/rates', { dept: 'Design', hourlyRate: 90 });
    await ok('post', '/team', { name: 'Ada', email: 'Ada@Example.invalid', dept: 'Design', hourlyRate: 120.5 });
    await ok('post', '/team', { name: 'Ben', email: 'ben@example.invalid', dept: 'design' });
    const meeting = await addMeeting({
      durationMinutes: 45,
      attendees: [{ email: 'ada@example.invalid' }, { email: 'BEN@example.invalid' }, { email: 'guest@example.invalid' }],
    });
    // By hand: 0.75 h x (120.50 + 90 + 60) = 202.875
    expect(meeting.cost).toBe(202.88);
    expect(meeting.rate_details.people).toEqual([
      { name: 'Ada', rate: 120.5, from: 'member' }, { name: 'Ben', rate: 90, from: 'department' }, { name: 'guest@example.invalid', rate: 60, from: 'default' },
    ]);
    expect((await meetings())[0].cost).toBe(202.88);
  });

  test('uses a level or region rate only for someone who has it', async () => {
    await ok('post', '/rates', { dept: 'Sales', hourlyRate: 50 });
    await ok('post', '/rates', { dept: 'Sales', level: 'Director', hourlyRate: 200 });
    expect((await addMeeting({ attendees: [{ dept: 'Sales' }] })).cost).toBe(50);
    expect((await addMeeting({ attendees: [{ dept: 'Sales', level: 'director' }] })).cost).toBe(200);
    expect((await addMeeting({ attendees: [{ dept: 'Sales', level: 'Intern' }] })).cost).toBe(50);
  });

  test('a rate change moves future meetings but not past ones, until asked', async () => {
    const past = await addMeeting();
    const future = await addMeeting({ startTime: at(2) });
    await ok('put', '/meeting-settings', { defaultHourlyRate: 100 });
    const cost = async id => (await meetings()).find(meeting => meeting.id === id).cost;
    expect(await cost(past.id)).toBe(75);
    expect(await cost(future.id)).toBe(100);
    expect(await ok('post', '/meetings/recalculate')).toEqual({ changed: 1 });
    expect(await cost(past.id)).toBe(100);
  });

  test('meetings saved before costs existed get one', async () => {
    await fetch(`${supabaseUrl}/__reset`, { method: 'POST', body: JSON.stringify({ userId: USER_ID, tables: { meetings: [
      { id: 'aaaaaaaa-0000-4000-8000-000000000001', user_id: USER_ID, title: 'Old', start_time: at(-1), duration_minutes: 120, attendees: ['A', 'B'], ai_project: null },
    ] } }) });
    const [old] = await meetings();
    expect(old.cost).toBe(300); // 2 h x 2 x 75
    expect(old.project_costs).toEqual([{ project: 'Unassigned', pct: 100, cost: 300 }]);
  });

  test('more meetings than one database page are all returned', async () => {
    const rows = Array.from({ length: 1234 }, (_, i) => ({ id: `row-${String(i).padStart(5, '0')}`, user_id: USER_ID, title: `M${i}`, start_time: at(-i / 24), duration_minutes: 60, attendees: [], cost: 1 }));
    await fetch(`${supabaseUrl}/__reset`, { method: 'POST', body: JSON.stringify({ userId: USER_ID, tables: { meetings: rows } }) });
    const list = await meetings();
    expect(new Set(list.map(meeting => meeting.id)).size).toBe(1234);
    expect(list[0].title).toBe('M0');
  });

  test('a split shares the cost to the cent and moves with the budget', async () => {
    for (const name of ['Alpha', 'Beta', 'Gamma']) await addProject(name);
    await ok('put', '/meeting-settings', { defaultHourlyRate: 100 });
    const { id } = await addMeeting({ project: 'Alpha' });
    await ok('post', `/meetings/${id}/split`, { parts: [{ aiProject: 'Alpha', pct: 33.33 }, { aiProject: 'Beta', pct: 33.33 }, { aiProject: 'Gamma', pct: 33.34 }] });
    const costs = (await meetings())[0].project_costs;
    expect(costs.map(part => part.cost)).toEqual([33.33, 33.33, 33.34]);
    const { rows } = await ok('get', '/budgets/overview');
    expect(rows.reduce((sum, row) => sum + row.spent, 0)).toBeCloseTo(100, 5);
    // Choosing one project again undoes the split.
    await ok('put', `/meetings/${id}/attribution`, { aiProject: 'Beta' });
    expect((await meetings())[0].project_costs).toEqual([{ project: 'Beta', pct: 100, cost: 100 }]);
  });

  test('the month starts at midnight where the person is', () => {
    const month = (zone, now) => meetingCost.currentMonth(zone, new Date(now));
    expect(month('Asia/Kolkata', '2026-11-30T19:00:00Z').key).toBe('2026-12');
    expect(month('Asia/Kolkata', '2026-11-30T19:00:00Z').start.toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(month('America/New_York', '2026-12-01T03:00:00Z').key).toBe('2026-11');
    // The clocks change inside this month: the two ends have different offsets.
    expect(month('America/New_York', '2026-03-15T00:00:00Z')).toMatchObject({ start: new Date('2026-03-01T05:00:00Z'), end: new Date('2026-04-01T04:00:00Z') });
    expect(month('nonsense', '2026-12-01T00:00:00Z').start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  test.each([
    ['no title', { title: ' ' }], ['no start', { startTime: undefined }], ['a zero duration', { durationMinutes: 0 }],
    ['a duration that is not a number', { durationMinutes: 'long' }], ['an unknown project', { project: 'Nope' }], ['attendees that are not a list', { attendees: 'Ada' }],
    ['an end before the start', { endTime: at(-3) }],
  ])('a meeting with %s is refused', async (_, change) => {
    const res = await send('post', '/meetings', { title: 'X', startTime: at(0), durationMinutes: 30, ...change });
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect(await meetings()).toEqual([]);
  });
});

describe('projects', () => {
  test('names and keywords tag meetings; two matches or none ask a person', async () => {
    await addProject('Website relaunch', { code: 'WEB-1', keywords: ['homepage', 'checkout flow'] });
    await addProject('Hiring', { keywords: ['interview'] });
    const tag = async title => {
      const { ai_project, tagged_by, requires_human_review } = await addMeeting({ title });
      return [ai_project, tagged_by, requires_human_review];
    };
    expect(await tag('Checkout-flow review')).toEqual(['Website relaunch', 'keyword', false]);
    expect(await tag('Weekly WEB-1 sync')).toEqual(['Website relaunch', 'keyword', false]);
    expect(await tag('Interviewing tips')).toEqual([null, null, true]); // part of a word is not a match
    expect(await tag('Homepage interview')).toEqual(['Hiring', 'keyword', true]); // the longer match is suggested
  });

  test('a new project settles meetings that were waiting, and one answer covers its repeats', async () => {
    await addMeeting({ title: 'Homepage review' });
    const weekly = await addMeeting({ title: 'Weekly sync' });
    await addMeeting({ title: 'Weekly sync' });
    expect((await addProject('Website', { keywords: ['homepage'] })).tagged).toBe(1);
    expect(await ok('put', `/meetings/${weekly.id}/attribution`, { aiProject: 'Website' })).toMatchObject({ alsoTagged: 1 });
    expect((await meetings()).filter(meeting => meeting.requires_human_review)).toEqual([]);
    expect(await addMeeting({ title: 'weekly  sync' })).toMatchObject({ ai_project: 'Website', tagged_by: 'history' });
  });

  test('a rename keeps meetings, splits and the cap; a used project cannot be deleted', async () => {
    const { project } = await addProject('Old name');
    await addProject('Other');
    const { id } = await addMeeting({ project: 'Old name' });
    await ok('post', `/meetings/${id}/split`, { parts: [{ aiProject: 'Old name', pct: 60 }, { aiProject: 'Other', pct: 40 }] });
    await ok('post', '/budgets', { project: 'Old name', monthlyCap: 1000 });
    await ok('put', `/projects/${project.id}`, { name: 'New name' });
    expect((await meetings())[0].project_costs.map(part => part.project)).toEqual(['New name', 'Other']);
    expect((await ok('get', '/budgets/overview')).rows).toContainEqual(expect.objectContaining({ project: 'New name', monthlyCap: 1000, spent: 45 }));
    expect((await send('delete', `/projects/${project.id}`)).status).toBe(409);
    expect((await ok('put', `/projects/${project.id}`, { status: 'archived' })).project).toMatchObject({ name: 'New name', status: 'archived' });
    expect((await send('post', '/projects', { name: 'new NAME' })).status).toBe(409);
  });

  test('nobody can read or change someone else\'s data', async () => {
    const { project } = await addProject('Mine');
    const { id } = await addMeeting({ project: 'Mine' });
    const { member } = await ok('post', '/team', { name: 'Ada', hourlyRate: 10 });
    for (const [method, path, body] of [
      ['put', `/projects/${project.id}`, { name: 'Taken' }], ['delete', `/projects/${project.id}`], ['put', `/team/${member.id}`, { name: 'Taken' }],
      ['delete', `/team/${member.id}`], ['delete', `/meetings/${id}`],
    ]) expect([path, (await send(method, path, body, someoneElse)).status]).toEqual([path, 404]);
    await ok('post', '/projects', { name: 'Theirs' }, someoneElse);
    await ok('post', '/projects', { name: 'Third' }, someoneElse);
    expect((await send('put', `/meetings/${id}/attribution`, { aiProject: 'Theirs' }, someoneElse)).status).toBe(404);
    expect((await send('post', `/meetings/${id}/split`, { parts: [{ aiProject: 'Theirs', pct: 50 }, { aiProject: 'Third', pct: 50 }] }, someoneElse)).status).toBe(404);
    expect((await ok('get', '/meetings', undefined, someoneElse)).meetings).toEqual([]);
    expect((await meetings())[0].project_costs).toEqual([{ project: 'Mine', pct: 100, cost: 75 }]);
    expect((await request(app).get('/api/meetings')).status).toBe(401);
  });
});

describe('AI tagging', () => {
  test('is asked only when turned on, only for unknown titles, and sends no names or emails', async () => {
    process.env.GEMINI_API_KEY = 'server-key';
    setGoogle({ aiAnswers: { 'Lighthouse audit': ['Website', 99], 'Mystery chat': ['Hiring', 40] } });
    await addProject('Website', { keywords: ['homepage'] });
    await addProject('Hiring');
    await addMeeting({ title: 'Lighthouse audit', attendees: [{ name: 'Ada', email: 'ada@example.invalid' }] });
    await addMeeting({ title: 'Mystery chat' });
    expect(googleState().aiRequests).toEqual([]);

    await ok('put', '/meeting-settings', { aiTagging: true });
    const byTitle = Object.fromEntries((await meetings()).map(meeting => [meeting.title, meeting]));
    expect(byTitle['Lighthouse audit']).toMatchObject({ ai_project: 'Website', tagged_by: 'ai', ai_confidence: 89, requires_human_review: false });
    expect(byTitle['Mystery chat']).toMatchObject({ ai_project: 'Hiring', ai_confidence: 40, requires_human_review: true });
    await addMeeting({ title: 'Homepage plan' });
    expect(googleState().aiRequests).toHaveLength(1);
    expect(JSON.stringify(googleState().aiRequests)).not.toMatch(/Ada|example\.invalid|server-key/);

    // A lower bar accepts the answer it already has.
    await ok('put', '/meeting-settings', { confidenceThreshold: 40 });
    expect((await meetings()).some(meeting => meeting.requires_human_review)).toBe(false);
  });

  test('a failing AI service sends the meeting to a person instead', async () => {
    process.env.GEMINI_API_KEY = 'server-key';
    await ok('put', '/meeting-settings', { aiTagging: true });
    await addProject('Website');
    expect(await addMeeting({ title: 'Mystery' })).toMatchObject({ ai_project: null, requires_human_review: true });
  });
});

describe('alerts', () => {
  test('a cap creates one alert near it and one at it, and raising it clears them', async () => {
    await addProject('Alpha');
    await ok('post', '/budgets', { project: 'Alpha', monthlyCap: 90 });
    const { id } = await addMeeting({ project: 'Alpha', startTime: at(0, -1), durationMinutes: 60 }); // $75 of $90
    expect((await alerts()).map(alert => alert.title)).toEqual(['Alpha is close to its monthly cap']);
    await addMeeting({ project: 'Alpha', startTime: at(0, -1), durationMinutes: 60 });
    const [alert, ...others] = await alerts();
    expect(others).toEqual([]);
    expect(alert).toMatchObject({ type: 'danger', title: 'Alpha has reached its monthly cap', description: '$150 of $90 spent on meetings this month (167%).' });
    // Resolved by the person: not raised again for the same reason.
    await ok('put', `/alerts/${alert.id}/resolve`);
    await ok('put', `/meetings/${id}/attribution`, { aiProject: 'Alpha' });
    expect((await alerts()).filter(item => !item.resolved)).toEqual([]);
    await ok('post', '/budgets', { project: 'Alpha', monthlyCap: 180 });
    expect((await alerts()).filter(item => !item.resolved).map(item => item.title)).toEqual(['Alpha is close to its monthly cap']);
    await ok('post', '/budgets', { project: 'Alpha', monthlyCap: 1000 });
    expect((await alerts()).filter(item => !item.resolved)).toEqual([]);
  });

  test('a planned meeting is not spent yet', async () => {
    const now = new Date('2026-12-10T12:00:00Z');
    await addProject('Alpha');
    await addMeeting({ project: 'Alpha', startTime: '2026-12-09T12:00:00Z' });
    await addMeeting({ project: 'Alpha', startTime: '2026-12-20T12:00:00Z' });
    const { projects } = await require('../utils/costAlerts').monthSpend(USER_ID, 'UTC', now);
    expect(projects.get('Alpha')).toEqual({ spent: 75, planned: 75 });
  });

  test('an expensive meeting creates one alert', async () => {
    await ok('put', '/meeting-settings', { expensiveMeetingCost: 150 });
    await addMeeting({ title: 'Small' });
    await addMeeting({ title: 'All hands', attendees: ['A', 'B'] });
    await ok('put', '/meeting-settings', { confidenceThreshold: 50 });
    const list = await alerts();
    expect(list.map(alert => alert.title)).toEqual(['Expensive meeting: All hands']);
    expect(list[0].description).toMatch(/^\$150 for 60 minutes with 2 people\./);
  });
});

test('an alert can be added and deleted by hand', async () => {
  const { alert } = await ok('post', '/alerts', { type: 'info', title: 'Note', description: 'Text' });
  expect((await alerts())[0]).toMatchObject({ title: 'Note', resolved: false });
  expect((await send('delete', `/alerts/${alert.id}`, undefined, someoneElse)).status).toBe(404);
  await ok('delete', `/alerts/${alert.id}`);
  expect(await alerts()).toEqual([]);
});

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
    expect(dump.data).toHaveProperty('team_members');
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

  test('imports meetings once, prices them, and leaves out what is not a meeting', async () => {
    await ok('post', '/team', { name: 'Ada', email: 'ada@example.invalid', hourlyRate: 125 });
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
    expect(list.map(meeting => meeting.cost)).toEqual([200, 200, 200]); // 75 + 125 for an hour
    expect(googleState().lists.at(-1)).toMatchObject({ syncToken: expect.any(String) });
  });

  test('changes and cancellations arrive; the person\'s own project choice and past rates stay', async () => {
    await addProject('Alpha');
    setGoogle({ events: [event('kept'), event('cancelled'), event('series_20261201T100000Z'), event('series_20261208T100000Z')] });
    await connect();
    await sync();
    const kept = (await meetings()).find(meeting => meeting.calendar_event_id === 'kept');
    await ok('put', `/meetings/${kept.id}/attribution`, { aiProject: 'Alpha' });
    await ok('put', '/meeting-settings', { defaultHourlyRate: 10 });

    setGoogle({ events: [event('kept', { summary: 'Renamed', start: { dateTime: at(-2) }, end: { dateTime: at(-2, 60) } }), { id: 'cancelled', status: 'cancelled' }, { id: 'series', status: 'cancelled' }] });
    expect(await sync()).toEqual({ added: 0, updated: 1, removed: 3 });
    let [meeting, ...others] = await meetings();
    expect(others).toEqual([]);
    expect(meeting).toMatchObject({ id: kept.id, title: 'Renamed', ai_project: 'Alpha', cost: 150 }); // moved, not priced again

    setGoogle({ events: [event('kept', { summary: 'Renamed', end: { dateTime: at(-1, 120) } })] });
    await sync();
    [meeting] = await meetings();
    expect(meeting).toMatchObject({ duration_minutes: 120, cost: 40, ai_project: 'Alpha' }); // longer: today's rate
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

  test('a calendar meeting removed here does not come back, and its details are gone', async () => {
    setGoogle({ events: [event('private', { summary: 'Doctor' })] });
    await connect();
    await sync();
    const [{ id }] = await meetings();
    await ok('delete', `/meetings/${id}`);
    await CalendarConnection.updateOne({}, { syncToken: null });
    await sync();
    expect(await meetings()).toEqual([]);
    const stored = (await (await fetch(`${supabaseUrl}/__state`)).json()).tables.meetings;
    expect(JSON.stringify(stored)).not.toMatch(/Doctor|ada@/);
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
    setGoogle({ events: [event('a')] });
    await connect();
    await sync();
    await ok('post', '/team', { name: 'Ada', hourlyRate: 10 });
    await addProject('Alpha');
    const { otp } = await require('../utils/otp').createOtpChallenge(USER_ID, 'delete_data');
    await ok('delete', '/user/data', { confirmEmail: 'e2e@example.invalid', otp });
    expect(googleState().revoked).toEqual(['fake-refresh']);
    const { tables } = await (await fetch(`${supabaseUrl}/__state`)).json();
    expect([tables.meetings, tables.projects, tables.team_members]).toEqual([[], [], []]);
    expect(await CalendarConnection.countDocuments()).toBe(0);
    expect(await mongoose.model('MeetingSettings').countDocuments({ ownerUid: USER_ID })).toBe(0);
  });
});
