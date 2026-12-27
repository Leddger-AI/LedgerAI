/** Google Meet, interviews and their transcripts, and confirming form answers, through the real API. */
const mongoose = require('mongoose');
const { setGoogle, googleState } = require('../../e2e/fakeGoogle.cjs');
const { USER_ID, getApp, someoneElse, useRealApi, send, ok } = require('./realApi');
const mockSent = [];
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: async (mail) => { mockSent.push(mail); } }) }));
jest.mock('../utils/smtpHost', () => ({ resolveSmtpHost: async () => ({ address: '192.0.2.1' }) }));

useRealApi();
beforeEach(() => { mockSent.length = 0; });

const later = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
const sender = () => mongoose.model('EmailAccount').create({ ownerUid: USER_ID, email: 'me@example.invalid', authMethod: 'app_password', appPassword: require('../utils/crypto').encrypt('x'), isDefault: true });
/** Agrees on Google's page and comes back, as a browser does. */
async function connect({ as, scope } = {}) {
  const { authUrl } = (await send('get', '/google-meet/auth', undefined, as)).body;
  if (scope) setGoogle({ scope });
  const back = await fetch(authUrl, { redirect: 'manual' });
  const { search } = new URL(back.headers.get('location'));
  const res = await require('supertest')(getApp()).get(`/api/google-calendar/callback${search}`);
  const address = new URL(res.headers.location);
  const answer = new URLSearchParams(address.hash.slice(1));
  return { page: address.pathname, grant: { code: answer.get('meet_grant'), state: answer.get('meet_state') } };
}
const connected = async () => ok('post', '/google-meet/connect', (await connect()).grant);
const book = (more) => ok('post', '/interviews', { candidateName: 'Ava', candidateEmail: 'ava@example.invalid', role: 'Designer', scheduledAt: later(24), ...more });

describe('Connecting', () => {
  test('goes through Google\'s page and back to Settings, and only for the person who asked', async () => {
    expect(await ok('get', '/google-meet/status')).toEqual({ available: true, connected: false });
    const { page, grant } = await connect();
    expect(page).toBe('/dashboard/settings/integrations');
    expect(googleState().asked).toContain('meetings.space.created');
    expect((await send('post', '/google-meet/connect', grant, someoneElse)).status).toBe(400);
    expect((await send('post', '/google-calendar/connect', grant)).status).toBe(400); // not good for anything else
    await ok('post', '/google-meet/connect', grant);
    expect(await ok('get', '/google-meet/status')).toMatchObject({ connected: true, email: 'calendar@example.invalid', needsReconnect: false });
    const stored = JSON.stringify(await mongoose.model('MeetConnection').findOne().lean());
    expect(stored).not.toMatch(/fake-(access|refresh)/);
  });

  test('says so when the Meet box was not ticked', async () => {
    const { grant } = await connect({ scope: 'https://www.googleapis.com/auth/userinfo.email' });
    expect((await send('post', '/google-meet/connect', grant)).body.error).toMatch(/Tick the Google Meet box/);
  });

  test('disconnecting withdraws the permission, unless the calendar uses the same Google account', async () => {
    await connected();
    await ok('delete', '/google-meet');
    expect(googleState().revoked).toEqual(['fake-refresh']);
    setGoogle({ reset: true });
    await connected();
    const { encrypt } = require('../utils/crypto');
    await mongoose.model('CalendarConnection').create({ ownerUid: USER_ID, googleEmail: 'calendar@example.invalid', refreshToken: encrypt('x') });
    await ok('delete', '/google-meet');
    expect(googleState().revoked).toEqual([]);
    expect((await ok('get', '/google-meet/status')).connected).toBe(false);
  });
});

describe('Booking', () => {
  test('makes a room of its own in the recruiter\'s account, and the invitation has its link', async () => {
    await connected();
    await sender();
    const [one, two] = [await book({ sendInvite: true, mayRecord: true }), await book()];
    expect(one.interview).toMatchObject({ provider: 'google_meet', meetSpace: 'spaces/1', inviteSent: true, mayRecord: true });
    expect(one.interview.meetingUrl).toMatch(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
    expect(two.interview.meetingUrl).not.toBe(one.interview.meetingUrl);
    const [mail] = mockSent;
    expect(mail).toMatchObject({ to: 'ava@example.invalid', from: 'me@example.invalid' });
    expect(mail.html).toContain(one.interview.meetingUrl);
    expect(mail.html).toContain('may be recorded');
    expect(mockSent).toHaveLength(1);
  });

  test('without a connection it asks for one, and takes an own link instead', async () => {
    const refused = await send('post', '/interviews', { candidateName: 'Ava', scheduledAt: later(24) });
    expect([refused.status, refused.body.code]).toEqual([409, 'meet_not_connected']);
    expect((await ok('get', '/interviews')).interviews).toEqual([]);
    expect((await book({ meetingUrl: 'https://zoom.example.invalid/j/1' })).interview.provider).toBe('custom');
    expect((await book({ meetingUrl: 'https://meet.google.com/abc-defg-hij' })).interview.provider).toBe('google_meet');
    for (const meetingUrl of ['javascript:alert(1)', 'http://meet.example.invalid', 'meet']) {
      expect((await send('post', '/interviews', { candidateName: 'Ava', scheduledAt: later(24), meetingUrl })).status).toBe(400);
    }
  });

  test('a permission taken back at Google is noticed and said', async () => {
    await connected();
    setGoogle({ meetStatus: 401 });
    const res = await send('post', '/interviews', { candidateName: 'Ava', scheduledAt: later(24) });
    expect([res.status, res.body.code]).toEqual([409, 'meet_not_connected']);
    expect((await ok('get', '/google-meet/status')).needsReconnect).toBe(true);
    setGoogle({ meetStatus: 429 });
    expect((await send('post', '/interviews', { candidateName: 'Ava', scheduledAt: later(24) })).body.error).toMatch(/a few new meetings a minute/);
  });

  test('cancelling tells the candidate only when asked to', async () => {
    await sender();
    const meetingUrl = 'https://meet.google.com/abc-defg-hij';
    const [quiet, told] = [(await book({ meetingUrl })).interview, (await book({ meetingUrl })).interview];
    expect(await ok('patch', `/interviews/${quiet._id}`, { status: 'cancelled' })).not.toHaveProperty('told');
    expect(mockSent).toHaveLength(0);
    expect(await ok('patch', `/interviews/${told._id}`, { status: 'cancelled', tellThem: true })).toMatchObject({ told: true });
    expect(mockSent[0]).toMatchObject({ to: 'ava@example.invalid', subject: 'Interview cancelled: Designer' });
    expect(mockSent[0].attachments[0].content).toContain('METHOD:CANCEL');
    await ok('patch', `/interviews/${told._id}`, { status: 'cancelled', tellThem: true }); // already cancelled
    expect(mockSent).toHaveLength(1);
  });

  test('ratings and notes are checked', async () => {
    const { interview } = await book({ meetingUrl: 'https://meet.google.com/abc-defg-hij' });
    expect((await ok('patch', `/interviews/${interview._id}`, { rating: 4, notes: 'Clear answers.' })).interview).toMatchObject({ rating: 4, notes: 'Clear answers.', status: 'scheduled' });
    for (const body of [{ rating: 6 }, { rating: 'x' }, { notes: {} }]) expect((await send('patch', `/interviews/${interview._id}`, body)).status).toBe(400);
    expect((await send('patch', `/interviews/${interview._id}`, { rating: 1 }, someoneElse)).status).toBe(404);
  });
});

describe('The call', () => {
  test('shows who joined and can be ended for everybody', async () => {
    await connected();
    const { interview } = await book();
    const path = `/interviews/${interview._id}`;
    expect(await ok('get', `${path}/calls`)).toEqual({ calls: [] });
    expect(await ok('post', `${path}/end-call`)).toEqual({ ended: false });
    setGoogle({ calls: { [interview.meetSpace]: { people: ['Ava', 'Me'] } } });
    expect((await ok('get', `${path}/calls`)).calls[0]).toMatchObject({ endedAt: null, people: [{ name: 'Ava' }, { name: 'Me' }] });
    expect((await send('post', `${path}/end-call`, undefined, someoneElse)).status).toBe(404);
    expect(await ok('post', `${path}/end-call`)).toEqual({ ended: true });
    expect((await ok('get', `${path}/calls`)).calls[0].endedAt).toBeTruthy();
  });

  test('cannot be controlled when the link is not from here', async () => {
    const { interview } = await book({ meetingUrl: 'https://meet.google.com/abc-defg-hij' });
    expect((await send('post', `/interviews/${interview._id}/end-call`)).status).toBe(409);
  });
});

describe('Transcripts', () => {
  const spoken = (recordedAt, text) => ({ recordedAt, seconds: 60, fileName: 'ava.webm', lines: [{ at: 1, who: 'you', text }, { at: 5, who: 'them', text: ' Hello. ' }, { at: 9, who: 'them', text: ' ' }] });
  test('are kept with their interview, once each, and only for its owner', async () => {
    const { interview } = await book({ meetingUrl: 'https://meet.google.com/abc-defg-hij' });
    const path = `/interviews/${interview._id}/transcript`;
    expect((await send('get', path)).status).toBe(404);
    const start = '2026-12-01T10:00:00.000Z';
    expect((await ok('post', path, spoken(start, 'Welcome.'))).interview.transcriptAt).toBeTruthy();
    await ok('post', path, spoken(start, 'Welcome.')); // sent twice
    await ok('post', path, spoken('2026-12-01T10:10:00.000Z', 'Again.'));
    const { transcript } = await ok('get', path);
    expect(transcript.lines.map((l) => [l.at, l.who, l.text])).toEqual([[1, 'you', 'Welcome.'], [5, 'them', 'Hello.'], [601, 'you', 'Again.'], [605, 'them', 'Hello.']]);
    expect(transcript.seconds).toBe(660);
    expect((await send('get', path, undefined, someoneElse)).status).toBe(404);
    expect((await send('post', path, spoken(start, 'x'), someoneElse)).status).toBe(404);
    expect((await send('post', path, { lines: 'x' })).status).toBe(400);
    expect((await ok('delete', path)).interview.transcriptAt).toBeNull();
    expect((await send('get', path)).status).toBe(404);
  });

  test('can be as long as an interview is', async () => {
    const { interview } = await book({ meetingUrl: 'https://meet.google.com/abc-defg-hij' });
    const lines = Array.from({ length: 3000 }, (_, i) => ({ at: i * 4, who: i % 2 ? 'you' : 'them', text: 'words '.repeat(30) }));
    await ok('post', `/interviews/${interview._id}/transcript`, { recordedAt: later(0), seconds: 12_000, lines });
  });
});

describe('Confirming answers', () => {
  const live = async (config) => {
    const { draft } = await ok('post', '/drafts', { title: 'Internship <b>', templateType: 'student', config: { toggles: { fullName: true, collegeEmail: true }, ...config } });
    await ok('put', `/drafts/${draft.draftId}/activate`, { expiresAt: later(5) });
    return (collegeEmail) => ok('post', `/forms/${draft.draftId}/submit`, { submittedData: { fullName: 'Ava http://spam.example', collegeEmail } });
  };
  const to = async (address, count) => {
    for (let i = 0; i < 20 && mockSent.filter((m) => m.to === address).length < count; i += 1) await new Promise((r) => { setTimeout(r, 25); });
    return mockSent.filter((m) => m.to === address);
  };

  test('happens only when the owner switched it on, and repeats nothing that was typed', async () => {
    await sender();
    await (await live())('off@example.invalid');
    await to('me@example.invalid', 1);
    expect(await to('off@example.invalid', 0)).toEqual([]);
    const answer = await live({ confirmAnswers: true });
    await answer('Ava@example.invalid');
    const [mail] = await to('ava@example.invalid', 1);
    expect(mail.html).toContain('Internship &lt;b&gt;');
    expect(mail.html).not.toContain('spam');
  });

  test('one address gets at most three a day, and none after unsubscribing', async () => {
    await sender();
    const answer = await live({ confirmAnswers: true });
    for (let i = 0; i < 5; i += 1) await answer('many@example.invalid');
    await ok('post', '/email/suppressions', { email: 'stop@example.invalid' });
    await answer('stop@example.invalid');
    await to('me@example.invalid', 6);
    expect(await to('many@example.invalid', 4)).toHaveLength(3);
    expect(await to('stop@example.invalid', 0)).toEqual([]);
  });
});
