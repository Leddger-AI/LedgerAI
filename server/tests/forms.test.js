/** Forms against the real API: counting answers, ending a form, and what a visitor is told. */
const { useRealApi, send, ok, insert, someoneElse } = require('./realApi');
const { labelledAnswers, validateSubmission } = require('../utils/publicFormFields');

useRealApi();
const later = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
const create = async (over = {}) => (await ok('post', '/drafts', { title: 'Internship', templateType: 'student', config: { toggles: { fullName: true } }, ...over })).draft;

test('a new form comes back whole, and nonsense is refused', async () => {
  expect(await create({ config: { settings: { styles: { customCSS: 'a{}<script>x</script>' } } } }))
    .toMatchObject({ title: 'Internship', status: 'draft', templateType: 'student', config: { settings: { styles: { customCSS: 'a{}' } } } });
  for (const body of [{}, { title: '  ' }, { title: 'x'.repeat(201) }, { title: 'A', templateType: 'other' }, { title: 'A', config: [] }]) {
    expect((await send('post', '/drafts', body)).status).toBe(400);
  }
  const { draftId } = await create();
  expect((await send('patch', `/drafts/${draftId}`, { title: ' ' })).status).toBe(400);
});

test('answers are counted past the 1,000 rows the database sends at once, and only the own ones', async () => {
  const [many, one, none] = [await create(), await create(), await create()];
  const answer = (draftId, i, over) => insert('form_submissions', { submission_id: `${draftId}-${i}`, draft_id: draftId, title: 'x', submitted_data: {}, submitted_at: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(), ...over });
  await Promise.all(Array.from({ length: 1040 }, (_, i) => answer(many.draftId, i)));
  await answer(one.draftId, 5);
  await answer(one.draftId, 6, { user_id: '22222222-2222-4222-8222-222222222222' });
  const { answers } = await ok('get', '/drafts/answers');
  expect(answers[many.draftId]).toMatchObject({ count: 1040, lastAt: '2026-01-01T00:17:19.000Z' });
  expect(answers[one.draftId].count).toBe(1);
  expect(answers[none.draftId]).toBeUndefined();
  expect((await ok('get', '/drafts/answers', undefined, someoneElse)).answers[many.draftId]).toBeUndefined();
});

test('ending a form closes the link at once; only the owner can, and only while it is live', async () => {
  const draft = await create();
  expect((await send('put', `/drafts/${draft.draftId}/end`)).status).toBe(404);
  await ok('put', `/drafts/${draft.draftId}/activate`, { expiresAt: later(5) });
  expect((await send('put', `/drafts/${draft.draftId}/end`, undefined, someoneElse)).status).toBe(404);
  await ok('post', `/forms/${draft.draftId}/submit`, { submittedData: { fullName: 'In time' } });
  expect((await ok('put', `/drafts/${draft.draftId}/end`)).draft).toMatchObject({ status: 'expired' });
  const closed = await send('get', `/forms/${draft.draftId}`);
  expect([closed.status, closed.body.reason, closed.headers['cache-control']]).toEqual([410, 'ended', 'no-store']);
  expect((await send('post', `/forms/${draft.draftId}/submit`, { submittedData: { fullName: 'Late' } })).status).toBe(410);
  await ok('put', `/drafts/${draft.draftId}/activate`, { expiresAt: later(5) });
  expect(await ok('get', `/forms/${draft.draftId}`)).toMatchObject({ title: 'Internship' });
});

test('a visitor is told why a form is not there', async () => {
  const { draftId } = await create();
  expect((await send('get', `/forms/${draftId}`)).body.reason).toBe('closed');
  expect((await send('get', '/forms/none')).body.reason).toBe('missing');
});

test('a team dropdown brings its own choices; older team forms keep their setting', () => {
  const old = { toggles: { department: true }, deptInputMode: 'dropdown', selectedDepartments: ['Design'] };
  expect(validateSubmission('team', old, { department: 'Legal' })).toBe('Invalid department');
  const edited = { ...old, blocks: [{ uuid: 'fld-department', type: 'dropdown', payload: { label: 'Department', options: [{ label: 'Legal', value: 'Legal' }] } }] };
  expect(validateSubmission('team', edited, { department: 'Legal' })).toBeNull();
  expect(validateSubmission('team', edited, { department: 'Design' })).toMatch(/Invalid option/);
});

test('the email to the owner uses the words of the form', () => {
  const config = { blocks: [{ uuid: 'a1', type: 'text', payload: { label: 'City' } }, { uuid: 'a2', type: 'text', payload: { label: 'City' } }, { uuid: 'a3', type: 'checkbox', payload: { label: 'I agree' } }] };
  expect(labelledAnswers('student', config, { a1: 'Oslo', a2: 'Pune', a3: true, x: '1' })).toEqual({ City: 'Oslo', 'City (a2)': 'Pune', 'I agree': 'Yes', x: '1' });
  expect(labelledAnswers('student', null, { x: '1' })).toEqual({ x: '1' });
});
