/** Private applications with a resume, and candidates from a file, through the real API. */
const { webcrypto } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const { USER_ID, someoneElse, useRealApi, getApp, send, ok, insert } = require('./realApi');

useRealApi();
const { subtle } = webcrypto;
const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
const b64 = (buf) => Buffer.from(buf).toString('base64');
const MB = 1024 * 1024;
let pair, publicKey;
beforeAll(async () => {
  pair = await subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
  publicKey = await subtle.exportKey('jwk', pair.publicKey);
});

async function sealed(answers, resume) {
  const aes = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const seal = async (plain) => {
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    return { iv: b64(iv), ciphertext: b64(await subtle.encrypt({ name: 'AES-GCM', iv }, aes, plain)) };
  };
  return {
    wrappedKey: b64(await subtle.encrypt(RSA, pair.publicKey, await subtle.exportKey('raw', aes))), ...await seal(Buffer.from(JSON.stringify(answers))),
    ...(resume && { resume: await seal(resume) }),
  };
}
async function open({ wrappedKey, iv, ciphertext }) {
  const aes = await subtle.importKey('raw', await subtle.decrypt(RSA, pair.privateKey, Buffer.from(wrappedKey, 'base64')), 'AES-GCM', false, ['decrypt']);
  return Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(iv, 'base64') }, aes, Buffer.from(ciphertext, 'base64')));
}
const makeLink = async (formConfig = {}, more = {}) => (await ok('post', '/recruiter/codes', { publicKey, title: 'Internship', formConfig, ...more })).code;
const apply = (code, body) => send('post', `/recruiter/codes/${code}/submissions`, body, someoneElse);
const inbox = async () => (await ok('get', '/recruiter/submissions')).submissions;
const stored = () => mongoose.model('RecruiterSubmission').find().lean();

describe('A resume', () => {
  const pdf = Buffer.concat([Buffer.from('%PDF-1.7 Resume of Asha'), Buffer.alloc(300_000, 'x')]);

  test('is kept encrypted, listed only by its size, and opened by the recruiter alone', async () => {
    const { code } = await makeLink({ requestResume: true });
    expect((await apply(code, await sealed({ name: 'Asha Rao', resumeName: 'asha.pdf' }, pdf))).status).toBe(201);
    const [row] = await stored();
    const bytes = Buffer.from(row.resume.data.buffer);
    expect(bytes.includes('Resume of Asha')).toBe(false);
    expect(Buffer.from(row.ciphertext, 'base64').includes('Asha')).toBe(false);
    // With a space or a dot: "Asha" alone turns up by chance in 400,000 random letters.
    expect(JSON.stringify(row)).not.toMatch(/Asha Rao|asha\.pdf/);

    const [one] = await inbox();
    expect(one.resume).toEqual({ size: pdf.length });
    const got = await ok('get', `/recruiter/submissions/${one.id}/resume`);
    expect((await open(got)).equals(pdf)).toBe(true);
    expect((await send('get', `/recruiter/submissions/${one.id}/resume`, undefined, someoneElse)).status).toBe(404);
    expect((await request(getApp()).get(`/api/recruiter/submissions/${one.id}/resume`)).status).toBe(401);
  });

  test('may have 2 MB and not a byte more', async () => {
    const { code } = await makeLink({ requestResume: true });
    expect((await apply(code, await sealed({}, Buffer.alloc(2 * MB)))).status).toBe(201);
    const over = await apply(code, await sealed({}, Buffer.alloc(2 * MB + 1)));
    expect([over.status, over.body.error]).toEqual([400, expect.stringContaining('2 MB')]);
    expect((await apply(code, await sealed({}, Buffer.alloc(3 * MB)))).status).toBe(413);
    expect((await stored())[0].resume.size).toBe(2 * MB);
    // Large bodies are read for nobody who is not signed in.
    expect((await request(getApp()).post(`/api/recruiter/codes/${code}/submissions`).send({ ciphertext: 'A'.repeat(MB) })).status).toBe(401);
  });

  test('has to be there when it is asked for, and only then', async () => {
    const { code } = await makeLink({ requestResume: true });
    const without = await apply(code, await sealed({}));
    expect([without.status, without.body.error]).toEqual([409, expect.stringContaining('A resume is asked for now')]);
    await ok('patch', `/recruiter/codes/${code}`, { formConfig: { requestResume: false } });
    expect((await apply(code, await sealed({}, pdf))).status).toBe(409);
    expect((await apply(code, await sealed({}))).status).toBe(201);
    for (const resume of [{ iv: 'x', ciphertext: 'AAAA' }, { iv: 'A'.repeat(16) }, 'text']) expect((await apply(code, { ...await sealed({}), resume })).status).toBe(400);
  });

  test('goes when the candidate sends again without one, and stays out of the download', async () => {
    const { code } = await makeLink({ requestResume: true });
    await apply(code, await sealed({}, pdf));
    const { data } = { data: await ok('get', '/user/export') };
    expect(JSON.stringify(data)).toContain('applicationsReceived');
    expect(JSON.stringify(data).length).toBeLessThan(50_000);
    await ok('patch', `/recruiter/codes/${code}`, { formConfig: {} });
    await apply(code, await sealed({}));
    expect(await inbox()).toEqual([expect.objectContaining({ resume: null })]);
  });
});

describe('A link', () => {
  test('shows visitors what is asked, never the owner; only the owner changes it', async () => {
    const { code } = await makeLink({ requestPortfolio: true, recruiterNotes: 'Hello' });
    const visit = async () => (await request(getApp()).get(`/api/recruiter/codes/${code}`)).body;
    const seen = await visit();
    expect(seen).toMatchObject({ title: 'Internship', closed: false, formConfig: { requestIdea: true, requestExperience: true, requestPortfolio: true, requestResume: false, recruiterNotes: 'Hello' } });
    expect(JSON.stringify(seen)).not.toContain(USER_ID);
    expect((await send('patch', `/recruiter/codes/${code}`, { title: 'Mine' }, someoneElse)).status).toBe(404);
    const { code: after } = await ok('patch', `/recruiter/codes/${code}`, { title: ' Design ', formConfig: { requestIdea: false, requestGithubPrivate: true }, keySaved: true, ownerUid: 'x', code: 'REC-AAAAAAAAAA' });
    expect(after).toMatchObject({ code, title: 'Design', keySavedAt: expect.any(String), formConfig: { requestIdea: false, requestGithubPrivate: false } });
    expect((await visit()).formConfig.requestIdea).toBe(false);
  });

  test('from before there were titles and switches asks what it always asked', async () => {
    await mongoose.model('RecruiterCode').collection.insertOne({ code: 'REC-ABCDEFGHJK', ownerUid: USER_ID, publicKeyJwk: publicKey, formConfig: { requestGithub: true } });
    expect((await ok('get', '/recruiter/codes')).codes[0]).toMatchObject({ title: '', closed: false, keySavedAt: null, formConfig: { requestIdea: true, requestExperience: true, requestResume: false, requestGithub: true } });
  });

  test('that is closed takes nothing and keeps what it has', async () => {
    const { code } = await makeLink();
    await apply(code, await sealed({}));
    await ok('patch', `/recruiter/codes/${code}`, { closed: true });
    expect((await request(getApp()).get(`/api/recruiter/codes/${code}`)).body).toEqual({ code, title: 'Internship', closed: true });
    expect((await apply(code, await sealed({}))).status).toBe(409);
    expect(await inbox()).toHaveLength(1);
  });

  test('lets a candidate see when they applied and take it back, but not that of others', async () => {
    const { code } = await makeLink();
    const mine = (as) => send('get', `/recruiter/codes/${code}/submissions/mine`, undefined, as).then((r) => r.body.submittedAt);
    await apply(code, await sealed({}));
    expect([await mine(someoneElse), await mine()]).toEqual([expect.any(String), null]);
    expect((await send('delete', `/recruiter/codes/${code}/submissions/mine`)).status).toBe(404);
    expect((await send('delete', `/recruiter/codes/${code}/submissions/mine`, undefined, someoneElse)).status).toBe(200);
    expect(await inbox()).toEqual([]);
  });
});

describe('Candidates from a file', () => {
  const add = (candidates) => send('post', '/candidates/import', { candidates });
  test('are added once, with their status and a note', async () => {
    const known = await insert('candidates', { name: 'Ada', email: 'Ada@Example.com', status: 'offer' });
    const { status, body } = await add([
      { name: 'Ada again', email: 'ada@example.com', status: 'new' }, { name: 'Lin', email: ' LIN@example.com', status: 'hired', note: 'Score: 8' },
      { name: 'Lin twice', email: 'lin@example.com' }, { name: 'No address' },
    ]);
    expect([status, body.added, body.known]).toEqual([201, 2, 2]);
    expect(body.candidates[0]).toEqual({ id: known.id, added: false });
    const { candidates } = await ok('get', '/candidates');
    expect(candidates.map((c) => [c.name, c.email, c.status]).sort()).toEqual([['Ada', 'Ada@Example.com', 'offer'], ['Lin', 'lin@example.com', 'hired'], ['No address', null, 'needs_contact_review']]);
    expect((await ok('get', `/candidates/${body.candidates[1].id}`)).notes[0].text).toBe('Score: 8');
    expect((await send('get', `/candidates/${body.candidates[1].id}`, undefined, someoneElse)).status).toBe(404);
    // A hire from a file says nothing about how long it took.
    expect(await ok('get', '/analysis/recruiting')).toMatchObject({ total: 3, daysToHire: null });
  });

  test('are refused as a whole when one of them is wrong', async () => {
    for (const wrong of [[], 'x', [null], [{}], [{ email: 'nope' }], [{ name: 'A', status: 'boss' }], Array(501).fill({ name: 'A' })]) expect((await add(wrong)).status).toBe(400);
    expect((await add([{ name: 'Fine', email: 'fine@example.com' }, { email: 'nope' }])).status).toBe(400);
    expect((await ok('get', '/candidates')).candidates).toEqual([]);
  });
});
