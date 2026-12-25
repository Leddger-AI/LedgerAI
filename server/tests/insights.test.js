/** Recruiting numbers, exports with their history, form analytics and documents, through the real API. */
const request = require('supertest');
const { USER_ID, someoneElse, useRealApi, getApp, send, ok, insert } = require('./realApi');
const { recruitingFunnel } = require('../utils/recruitingFunnel');
const { csvCell } = require('../utils/csv');
const AuditLog = require('../models/AuditLog');

useRealApi();
const me = { Authorization: `Bearer x.${Buffer.from(JSON.stringify({ email: 'owner@e2e.test' })).toString('base64url')}.x` };
const get = (path) => request(getApp()).get(`/api${path}`).set(me).buffer(true);

describe('Recruiting numbers', () => {
  test('count how far each candidate came, also those who left', async () => {
    const add = (name, more) => insert('candidates', { name, email: `${name}@example.com`, status: 'new', created_at: new Date(Date.now() - 10 * 86_400_000).toISOString(), ...more });
    const move = async ({ id }, ...stages) => { for (const status of stages) await ok('patch', `/candidates/${id}`, { status }); };
    // A slow database: whoever gets an answer must still find the move in the numbers.
    const write = AuditLog.create.bind(AuditLog);
    const slow = jest.spyOn(AuditLog, 'create').mockImplementation(async (...args) => { await new Promise((r) => { setTimeout(r, 200); }); return write(...args); });
    await add('waits');
    await add('nomail', { status: 'needs_contact_review' });
    await move(await add('rejected-late'), 'screening', 'interview', 'rejected');
    await move(await add('left-early'), 'withdrawn');
    await move(await add('skips'), 'offer');
    await move(await add('hired'), 'screening', 'interview', 'offer', 'hired');
    await move(await add('moved-back'), 'hired', 'screening');
    await insert('candidates', { user_id: '99999999-9999-4999-8999-999999999999', name: 'not mine', status: 'hired' });
    slow.mockRestore();

    const data = await ok('get', '/analysis/recruiting');
    expect(data.total).toBe(7);
    expect(data.steps).toEqual([
      { id: 'new', reached: 7, here: 2, left: 1 },
      { id: 'screening', reached: 4, here: 1, left: 0 },
      { id: 'interview', reached: 3, here: 0, left: 1 },
      { id: 'offer', reached: 2, here: 1, left: 0 },
      { id: 'hired', reached: 1, here: 1, left: 0 },
    ]);
    expect(data).toMatchObject({ rejected: 1, withdrawn: 1, daysToHire: 10, withoutHistory: 0 });
    // Everybody who reached a step is still there, left, or went on.
    data.steps.forEach((s, i) => expect(s.reached).toBe(s.here + s.left + (data.steps[i + 1]?.reached || 0)));
  });

  test('a later change of the record does not make hiring look slower', () => {
    const { daysToHire, withoutHistory } = recruitingFunnel([
      { id: 1, status: 'hired', created_at: '2026-01-01', updated_at: '2026-06-01' },
      { id: 2, status: 'rejected', created_at: '2026-01-01' },
    ], [{ entityId: '1', meta: { status: 'hired' }, createdAt: '2026-01-05' }]);
    expect([daysToHire, withoutHistory]).toEqual([4, 1]);
    expect(recruitingFunnel([], []).daysToHire).toBeNull();
  });
});

describe('Export', () => {
  const meeting = (title, attendees = 2) => ok('post', '/meetings', {
    title, startTime: '2026-12-01T10:00:00Z', endTime: '2026-12-01T10:30:00Z', durationMinutes: 30,
    attendees: Array.from({ length: attendees }, (_, i) => ({ email: `p${i}@example.com` })), aiProject: 'Harbour', aiConfidence: 90, requiresHumanReview: false,
  });

  test('every format has every row, and the history remembers them', async () => {
    await meeting('Łódź und Zürich');
    const csv = await get('/export?scope=meetings&format=csv');
    expect(csv.text.charCodeAt(0)).toBe(0xFEFF); // so that Excel shows the letters
    expect(csv.text).toContain('"Łódź und Zürich","Harbour","90","30","2","1"');
    const json = await ok('get', '/export?scope=meetings&format=xlsx');
    expect(json).toMatchObject({ count: 1, columns: expect.arrayContaining(['Title', 'PersonHours']) });
    const pdf = await get('/export?scope=meetings&format=pdf').parse((res, done) => { const parts = []; res.on('data', (p) => parts.push(p)); res.on('end', () => done(null, Buffer.concat(parts))); });
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    const empty = await get('/export?scope=candidates&format=csv');
    expect(empty.text).toBe('\uFEFF"Name","Email","GitHub","Status","CreatedAt"');

    const { history } = await ok('get', '/export/history');
    expect(history.map((h) => [h.scope, h.format, h.rows])).toEqual([['candidates', 'csv', 0], ['meetings', 'pdf', 1], ['meetings', 'xlsx', 1], ['meetings', 'csv', 1]]);
    expect((await send('get', '/export/history', undefined, someoneElse)).body.history).toEqual([]);
    expect((await send('get', '/export?scope=constructor')).status).toBe(400);
    expect((await send('get', '/export?scope=team&format=exe')).status).toBe(400);
  });

  test('more rows than one page of the database are all there, in the PDF too', async () => {
    for (let i = 0; i < 1005; i += 1) await insert('candidates', { name: `Person ${i}`, email: `p${i}@example.com` });
    expect((await ok('get', '/export?scope=candidates&format=json')).count).toBe(1005);
    const tablePdf = require('../utils/tablePdf');
    const pages = async (n) => (await tablePdf({ title: 'T', note: 'n', columns: ['Name'], rows: Array.from({ length: n }, (_, i) => [`Person ${i}`]) }))
      .toString('latin1').match(/\/Type \/Page\b(?!s)/g).length;
    expect([await pages(1), await pages(150)]).toEqual([1, 6]);
  });

  test('a name cannot become a formula, but numbers stay numbers', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell('@SUM(1)')).toBe('"\'@SUM(1)"');
    expect(csvCell("+cmd|' /C calc'!A0")).toBe("\"'+cmd|' /C calc'!A0\"");
    expect([csvCell('+49 (170) 12-34'), csvCell(-5), csvCell('a=b'), csvCell(null)]).toEqual(['"+49 (170) 12-34"', '"-5"', '"a=b"', '""']);
  });
});

describe('Form analytics', () => {
  const blocks = [
    { uuid: 'fld-fullName', type: 'text', payload: { label: 'Full name' } },
    { uuid: 'fld-phone', type: 'text', payload: { label: 'Phone' } },
    { uuid: 'fld-stars', type: 'rating', payload: { label: 'How was it?', maxRating: 10 } },
    { uuid: 'fld-size', type: 'radio', payload: { label: 'Size', options: ['S', 'M', 'L'] } },
    { uuid: 'fld-ok', type: 'checkbox', payload: { label: 'Agree' } },
  ];

  test('answers that are missing in analytics are copied once, and counted by the kind of question', async () => {
    const { draftId } = await ok('post', '/drafts', { title: 'Survey', templateType: 'student', config: { blocks } });
    const answers = [
      { fullName: 'Ada', phone: '5', stars: 9, size: 'M', ok: true },
      { fullName: 'Lin', phone: '3', stars: '4', size: 'M', ok: false },
      { fullName: 'Noor', phone: '', size: 'XL' },
    ];
    for (const [i, submitted_data] of answers.entries()) {
      await insert('form_submissions', { submission_id: `lost-${i}`, draft_id: draftId, template_type: 'student', title: 'Survey', submitted_data, submitted_at: '2026-12-20T23:30:00Z' });
    }
    expect((await ok('get', '/analytics/overview')).totalSubmissions).toBe(0);
    expect((await ok('post', '/analytics/sync')).submissionsSynced).toBe(3);
    expect((await ok('post', '/analytics/sync')).submissionsSynced).toBe(0);
    expect((await ok('get', '/analytics/overview')).totalSubmissions).toBe(3);

    const { fieldStats } = await ok('get', `/analytics/templates/${draftId}`);
    expect(fieldStats.phone).toEqual({ totalFilled: 2, completionRate: 67 }); // "5" and "3" are not stars
    expect(fieldStats.stars).toMatchObject({ avg: 6.5, min: 4, max: 9, outOf: 10 });
    expect(Object.keys(fieldStats.stars.distribution)).toHaveLength(10);
    expect(fieldStats.size.choices).toEqual([{ label: 'S', count: 0 }, { label: 'M', count: 2 }, { label: 'L', count: 0 }, { label: 'XL', count: 1 }]);
    expect(fieldStats.ok.choices).toEqual([{ label: 'Yes', count: 1 }, { label: 'No', count: 1 }]);
    const csv = await get(`/analytics/export/templates/${draftId}?format=csv`);
    expect(csv.text.split('\n')[0]).toBe('\uFEFF"Answer ID","Sent at","Full name","Phone","How was it?","Size","Agree"');
  });

  test('an answer counts for the day it had where the person is', async () => {
    const { getSubmissionTrends } = require('../utils/analyticsUtils');
    await require('../models/TemplateSubmission').create({ submissionId: 'x', draftId: 'd', ownerUid: USER_ID, title: 'T', submittedData: { a: 1 }, submittedAt: new Date('2026-12-20T23:30:00Z') });
    const day = async (zone) => (await getSubmissionTrends(USER_ID, 7, zone, new Date('2026-12-24T12:00:00Z'))).filter((d) => d.count).map((d) => d.date);
    expect([await day('UTC'), await day('Asia/Kolkata'), await day('Nowhere/Land')]).toEqual([['2026-12-20'], ['2026-12-21'], ['2026-12-20']]);
    const days = await getSubmissionTrends(USER_ID, 7, 'UTC', new Date('2026-12-24T12:00:00Z'));
    expect([days.length, days[0].date, days[6].date]).toEqual([7, '2026-12-18', '2026-12-24']);
  });
});

describe('Knowledge base', () => {
  const add = (name, text) => request(getApp()).post('/api/kb/ingest/file').set(me).attach('file', Buffer.from(text), name);

  test('a document can be added, asked about, opened and deleted, by its owner only', async () => {
    const added = await add('Über uns.txt', 'The office opens at 9.\n\nThe door code is 4711.');
    expect(added.status).toBe(201);
    expect(added.body.document).toMatchObject({ file_name: 'Über uns.txt', source_type: 'file' });
    expect((await add('Über uns.txt', 'Other text')).body.error).toMatch(/already have a document called Über uns\.txt/);
    expect((await add('empty.txt', '  ')).status).toBe(400);

    const { document_id: id } = added.body.document;
    expect(await ok('get', '/kb/documents')).toMatchObject({ documents: [{ document_id: id }], ai: false });
    const { by, sources } = await ok('post', '/kb/ask', { question: 'What is the door code?' });
    expect([by, sources[0].quote, sources[0].document_id]).toEqual(['passages', 'The door code is 4711.', id]);
    expect((await ok('get', `/kb/documents/${id}`)).document.text).toContain(sources[0].quote);
    expect((await send('post', '/kb/ask', { question: ' ' })).status).toBe(400);

    expect((await send('post', '/kb/ask', { question: 'What is the door code?' }, someoneElse)).body.by).toBe('empty');
    expect((await send('get', `/kb/documents/${id}`, undefined, someoneElse)).status).toBe(404);
    expect((await send('delete', `/kb/documents/${id}`, undefined, someoneElse)).status).toBe(404);
    await ok('delete', `/kb/documents/${id}`);
    expect((await ok('get', '/kb/documents')).documents).toEqual([]);
  });

  test('a Slack thread is a document too', async () => {
    const { document } = await ok('post', '/kb/ingest/slack', { name: 'Launch', messages: [{ user_id: 'U1', text: 'We launch on Friday.', ts: '1718283600.0001' }, null, { text: '' }] });
    expect(document).toMatchObject({ file_name: 'Launch', source_type: 'slack' });
    expect((await ok('post', '/kb/ask', { question: 'When do we launch?' })).sources[0].quote).toContain('Friday');
    expect((await send('post', '/kb/ingest/slack', { messages: [{}] })).status).toBe(400);
  });
});
