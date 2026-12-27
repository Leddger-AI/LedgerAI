/** Projects, measured team hours, candidates and interviews, through the real API. */
const mongoose = require('mongoose');
const mockSent = [];
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: async (mail) => { mockSent.push(mail); } }) }));
jest.mock('../utils/smtpHost', () => ({ resolveSmtpHost: async () => ({ address: '192.0.2.1' }) }));
const { USER_ID, someoneElse, useRealApi, send, ok, insert } = require('./realApi');

useRealApi();
beforeEach(() => { mockSent.length = 0; });

const HOUR = 3_600_000;
const from = (hours) => new Date(Date.now() + hours * HOUR).toISOString();
const meet = (title, minutes, emails, more = {}) => ok('post', '/meetings', {
  title, startTime: from(-1), endTime: from(0), durationMinutes: minutes, attendees: emails.map((email) => (email.includes('@') ? { email } : { name: email })),
  aiProject: 'Harbour', aiConfidence: 95, requiresHumanReview: false, ...more,
}).then(({ meeting }) => meeting);

describe('Team hours', () => {
  test('are the sum of the meetings a member attended, whatever is typed by hand', async () => {
    const { member: ada } = await ok('post', '/team-members', { name: 'Ada', email: 'Ada@Example.com ', hours: 99 });
    await ok('post', '/team-members', { name: 'Lin', email: 'lin@example.com' });
    await ok('post', '/team-members', { name: 'Noor' });
    await meet('One', 90, ['ada@example.com', 'lin@example.com', 'guest@example.org']);
    await meet('Two', 30, ['ADA@example.com', 'ada@example.com']); // the same person twice
    await meet('Later', 60, ['ada@example.com'], { startTime: from(24), endTime: from(25) }); // not held yet
    await meet('Only names', 60, ['Ada', 'Noor']);

    const { members, coverage } = await ok('get', '/team-members');
    const of = (name) => members.find((m) => m.name === name);
    expect(of('Ada').measured).toMatchObject({ hours: 2, meetings: 2 });
    expect(of('Ada').hours).toBe(99);
    expect(of('Lin').measured).toMatchObject({ hours: 1.5, meetings: 1 });
    expect(of('Noor').measured).toBeNull(); // no email, so nothing is guessed from the name
    expect(coverage).toEqual({ meetings: 3, withEmails: 2 });

    const { meetings } = await ok('get', `/team-members/${ada._id}/meetings`);
    expect(meetings.map((m) => m.title).sort()).toEqual(['One', 'Two']);
    expect(meetings.reduce((sum, m) => sum + m.minutes, 0) / 60).toBe(of('Ada').measured.hours);
    expect((await send('get', `/team-members/${ada._id}/meetings`, undefined, someoneElse)).status).toBe(404);
  });

  test('count this month in UTC, and survive guests that are not people', () => {
    const { measureTeam } = require('../utils/teamHours');
    const members = [{ _id: 1, email: 'a@x.co' }];
    const guests = [{ email: 'a@x.co' }];
    const { measured, coverage } = measureTeam(members, [
      { start_time: '2026-12-01T00:00:00Z', duration_minutes: 60, attendees: guests },
      { start_time: '2026-11-30T23:59:00Z', duration_minutes: 30, attendees: guests },
      { start_time: '2026-12-02T10:00:00Z', duration_minutes: 60, attendees: [null, 'a@x.co', { name: 'A' }] },
      { start_time: '2026-12-02T10:00:00Z', duration_minutes: 60, attendees: null },
    ], new Date('2026-12-24T12:00:00Z'));
    expect(measured.get('1')).toEqual({ hours: 1.5, monthHours: 1, meetings: 2 });
    expect(coverage).toEqual({ meetings: 4, withEmails: 2 });
  });

  test('a member can be corrected, but not with a broken email or no name', async () => {
    const { member } = await ok('post', '/team-members', { name: 'Ada' });
    expect((await ok('patch', `/team-members/${member._id}`, { name: 'Ada L', email: 'ada@example.com' })).member).toMatchObject({ name: 'Ada L', email: 'ada@example.com' });
    expect((await send('patch', `/team-members/${member._id}`, { email: 'ada@' })).status).toBe(400);
    expect((await send('patch', `/team-members/${member._id}`, { name: ' ' })).status).toBe(400);
    expect((await send('post', '/team-members', { name: 'X', email: 'nope' })).status).toBe(400);
  });
});

describe('Projects', () => {
  const add = (name, code, more) => ok('post', '/projects', { name, code, ...more }).then(({ project }) => project);
  const projects = async () => (await ok('get', '/projects')).projects;

  test('a new project never replaces another one', async () => {
    await add('Harbour', 'HRB', { monthlyHours: 5 });
    expect((await send('post', '/projects', { name: 'Beacon', code: 'hrb' })).body.error).toMatch(/code hrb/);
    expect((await send('post', '/projects', { name: 'harbour', code: 'H2' })).status).toBe(409);
    expect((await projects()).map((p) => [p.name, p.budget])).toEqual([['Harbour', 5]]);
  });

  test('a budget set before the project existed is kept', async () => {
    await ok('post', '/budgets', { project: 'Harbour', monthlyHours: 7 });
    await add('Harbour', 'HRB');
    expect((await projects())[0].budget).toBe(7);
  });

  test('a new name goes to its meetings, splits and budget', async () => {
    const harbour = await add('Harbour', 'HRB', { monthlyHours: 50 });
    const beacon = await add('Beacon', 'BCN');
    await meet('Whole', 60, ['a', 'b']);
    const shared = await meet('Shared', 60, ['a', 'b']);
    await ok('post', `/meetings/${shared.id}/split`, { parts: [{ aiProject: 'Harbour', pct: 25 }, { aiProject: 'Beacon', pct: 75 }] });
    await ok('patch', `/projects/${harbour._id}`, { name: 'Marina' });
    const { rows } = await ok('get', '/budgets/overview');
    expect(rows.find((r) => r.project === 'Marina')).toMatchObject({ usedHours: 2.5, monthlyHours: 50 });
    expect(rows.some((r) => r.project === 'Harbour')).toBe(false);
    expect((await send('patch', `/projects/${beacon._id}`, { name: 'Marina' })).status).toBe(409);
    expect((await send('patch', `/projects/${beacon._id}`, { status: 'Gone' })).status).toBe(400);
    expect((await send('patch', `/projects/${beacon._id}`, { name: 'Mine' }, someoneElse)).status).toBe(404);
  });

  test('only a project without meetings can be deleted, and its budget goes with it', async () => {
    const harbour = await add('Harbour', 'HRB', { monthlyHours: 5 });
    const { id } = await meet('Whole', 60, ['a']);
    expect((await send('delete', `/projects/${harbour._id}`)).status).toBe(409);
    await ok('delete', `/meetings/${id}`);
    await ok('delete', `/projects/${harbour._id}`);
    expect((await ok('get', '/budgets')).budgets).toEqual([]);
  });
});

describe('Candidates and interviews', () => {
  const person = (more) => insert('candidates', { name: 'Asha <b>Rao</b>', email: 'asha@example.com', status: 'screening', ...more });
  const book = (more) => ok('post', '/interviews', { candidateName: 'Asha <b>Rao</b>', candidateEmail: 'asha@example.com', role: 'Designer', scheduledAt: '2027-01-05T10:00:00Z', meetingUrl: 'https://meet.google.com/abc-defg-hij', ...more });
  const detail = (id) => ok('get', `/candidates/${id}`);

  test('booking from a candidate links the interview and moves them to interview', async () => {
    const { id } = await person();
    const { interview, inviteProblem, candidateStatus } = await book({ candidateId: id, sendInvite: true });
    expect([inviteProblem, candidateStatus]).toEqual(['no_account', 'interview']);
    await book(); // booked before interviews were linked: found by email
    await book({ candidateEmail: 'else@example.com' });
    const { candidate, interviews } = await detail(id);
    expect(candidate.status).toBe('interview');
    expect(interviews.map((i) => i.candidateEmail)).toEqual(['asha@example.com', 'asha@example.com']);
    expect(interviews.some((i) => i._id === interview._id)).toBe(true);
  });

  test('booking does not move someone who is further along', async () => {
    const { id } = await person({ status: 'offer' });
    expect((await book({ candidateId: id })).candidateStatus).toBe('offer');
    expect((await detail(id)).candidate.status).toBe('offer');
  });

  test('the invitation gives the time in the sender\'s time zone, and shows names as text', async () => {
    const { encrypt } = require('../utils/crypto');
    await mongoose.model('EmailAccount').create({ ownerUid: USER_ID, email: 'hr@example.com', authMethod: 'app_password', appPassword: encrypt('x'), isDefault: true });
    expect(await book({ sendInvite: true, timeZone: 'Asia/Kolkata' })).toMatchObject({ inviteSent: true, inviteProblem: null });
    expect(mockSent[0].to).toBe('asha@example.com');
    expect(mockSent[0].html).toMatch(/Tuesday,? 5 January 2027 at 15:30 GMT\+5:30/);
    expect(mockSent[0].html).toContain('Asha &lt;b&gt;Rao&lt;/b&gt;');
    expect(mockSent[0].attachments[0].content).toContain('DTSTART:20270105T100000Z');
    await book({ sendInvite: true, timeZone: 'Nowhere/Land' });
    expect(mockSent[1].html).toMatch(/at 10:00 UTC/);
  });

  test('notes and interviews stay with their owner', async () => {
    const { id } = await person();
    const { note } = await ok('post', `/candidates/${id}/notes`, { text: ' Good portfolio ' });
    expect((await detail(id)).notes).toMatchObject([{ id: note.id, text: 'Good portfolio' }]);
    expect((await send('post', `/candidates/${id}/notes`, { text: '  ' })).status).toBe(400);
    expect((await send('post', `/candidates/${id}/notes`, { text: 'x' }, someoneElse)).status).toBe(404);
    expect((await send('delete', `/candidates/${id}/notes/${note.id}`, undefined, someoneElse)).status).toBe(404);
    expect((await send('post', '/interviews', { candidateId: id, candidateName: 'A', scheduledAt: from(5) }, someoneElse)).status).toBe(404);
    await ok('delete', `/candidates/${id}/notes/${note.id}`);
    expect((await detail(id)).notes).toEqual([]);
  });
});
