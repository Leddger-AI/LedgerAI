/** Example data: everywhere, never sent, and gone again without touching what is the person's own. */
const { EMAIL, USER_ID, ok, send, someoneElse, useRealApi } = require('./realApi');

useRealApi();
const { exampleRecords } = require('../utils/exampleRecords');
const LISTS = {
  '/meetings': 'meetings', '/alerts': 'alerts', '/projects': 'projects', '/budgets': 'budgets', '/team-members': 'members',
  '/candidates': 'candidates', '/submissions': 'submissions', '/drafts': 'drafts', '/interviews': 'interviews', '/email/drafts': 'drafts',
  '/email/campaigns': 'campaigns', '/email/scheduled': 'campaigns', '/email/suppressions': 'suppressions', '/spreadsheets/metadata': 'spreadsheets',
  '/kb/documents': 'documents', '/user/departments': 'departments',
};
const counts = async () => Object.fromEntries(await Promise.all(Object.entries(LISTS).map(async ([path, key]) => [path, (await ok('get', path))[key].length])));

test('fills every list, keeps what is there, and takes only itself out again', async () => {
  await ok('post', '/projects', { name: 'My own', code: 'WEB' }); // a code the examples want too
  await ok('post', '/meetings', { title: 'Mine', durationMinutes: 30, startTime: new Date(), aiProject: 'My own' });
  const before = await counts();
  expect(await ok('get', '/examples')).toEqual({ there: false });

  await ok('post', '/examples', { offset: -330 });
  const during = await counts();
  for (const path of Object.keys(LISTS)) expect([path, during[path] > before[path]]).toEqual([path, true]);
  expect((await ok('get', '/projects')).projects.filter((p) => p.code === 'WEB').map((p) => p.name)).toEqual(['My own']);
  expect((await send('post', '/examples', {})).status).toBe(409);
  const { rows } = await ok('get', '/budgets/overview');
  expect(rows.some((r) => r.pct >= 100)).toBe(true);

  // Added to an example since: it goes with it.
  const { candidates } = await ok('get', '/candidates');
  await ok('post', `/candidates/${candidates[0].id}/notes`, { text: 'Later' });
  expect(await ok('delete', '/examples')).toEqual({ there: false, codes: [] });
  expect(await counts()).toEqual(before);
  for (const name of ['CandidateNote', 'MeetingSplit', 'TemplateData', 'TemplateSubmission', 'AnalyticsReport', 'ExampleData']) {
    expect([name, await require(`../models/${name}`).countDocuments({ ownerUid: USER_ID })]).toEqual([name, 0]);
  }
  expect(await require('../models/AuditLog').countDocuments({ action: 'candidate.status_updated' })).toBe(0);
});

test('no example email can be sent: not when it is due, not after a restart, not again', async () => {
  await ok('post', '/examples', {});
  const EmailCampaign = require('../models/EmailCampaign');
  const { processCampaign, requeueWaitingCampaigns } = require('../utils/emailCampaignFlow');
  const waiting = await EmailCampaign.findOneAndUpdate({ status: 'scheduled' }, { scheduledAt: new Date(0) }, { returnDocument: 'after' });
  expect(waiting.example).toBe(true);
  await processCampaign(waiting._id);
  await requeueWaitingCampaigns(); // would need the scheduler, which is not running here
  expect((await EmailCampaign.findById(waiting._id)).status).toBe('scheduled');
  const sent = await EmailCampaign.findOne({ status: 'partial' });
  const failed = sent.recipients.find((r) => r.status === 'failed');
  expect((await send('post', `/email/campaigns/${sent._id}/retry`, { recipientIds: [failed._id] })).status).toBe(409);
  await ok('delete', '/examples');
});

test('applications need a link of the same person, and the link goes with them', async () => {
  const sealed = [{ wrappedKey: 'A'.repeat(512), iv: 'A'.repeat(16), ciphertext: 'A'.repeat(64) }];
  const { code: { code } } = await ok('post', '/recruiter/codes', { title: 'Developer', publicKey: { kty: 'RSA', n: 'x'.repeat(512), e: 'AQAB' }, formConfig: {} });
  expect((await send('post', '/examples/applications', { code, sealed })).status).toBe(404); // no examples yet
  await ok('post', '/examples', {});
  await ok('post', '/examples/applications', { code, sealed });
  expect((await send('post', '/examples/applications', { code, sealed: [{}] })).status).toBe(400);
  expect((await send('post', '/examples/applications', { code, sealed }, someoneElse)).status).toBe(404);
  expect((await ok('get', '/recruiter/submissions')).submissions).toHaveLength(1);
  expect((await ok('delete', '/examples')).codes).toEqual([code]);
  expect((await ok('get', '/recruiter/codes')).codes).toEqual([]);
});

test('on any day of the year: working hours where the person is, addresses nobody owns', () => {
  for (const day of ['2027-01-01T00:30:00Z', '2027-02-28T23:30:00Z', '2027-06-15T12:00:00Z']) {
    for (const offset of [-330, 0, 480]) {
      const { tables, collections } = exampleRecords({ ownerUid: USER_ID, email: EMAIL, now: new Date(day), offset });
      const local = tables.meetings.map((m) => new Date(new Date(m.start_time).getTime() - offset * 60_000));
      expect(local.every((d) => d.getUTCHours() >= 9 && d.getUTCHours() < 17 && ![0, 6].includes(d.getUTCDay()))).toBe(true);
      const addresses = JSON.stringify({ tables, collections }).match(/[\w.+-]+@[\w.-]+/g).filter((a) => a !== EMAIL);
      expect(addresses.filter((a) => !a.endsWith('@example.com'))).toEqual([]);
    }
  }
});
