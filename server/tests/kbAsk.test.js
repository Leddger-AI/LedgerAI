const { askKnowledgeBase, passagesOf, textOf } = require('../utils/kbAsk');
const { splitTextRecursively } = require('../utils/knowledgeSplitter');

const doc = (file_name, text) => ({ document_id: file_name, file_name, chunks: splitTextRecursively(text).map((content) => ({ content })) });
const HANDBOOK = `Welcome to the studio. We are glad you are here.

Employees get 28 days of paid holiday each year. Unused days expire on 31 March.

Expenses above 200 euros need an approval by the team lead before you buy anything.`;
const docs = [doc('handbook.pdf', HANDBOOK), doc('server-notes.txt', 'Project Phoenix runs on PostgreSQL port 5432 with TLS 1.3.\nThe standup is on Monday morning.')];
const ask = (question, more = {}) => askKnowledgeBase({ question, apiKey: '', docsOverride: docs, ...more });

/** Gemini answers with this reply; returns what it was sent. */
const gemini = (reply, status = 200) => {
  const calls = [];
  jest.spyOn(global, 'fetch').mockImplementation(async (url, { body, headers }) => {
    calls.push({ url, headers, prompt: JSON.parse(body).contents[0].parts[0].text });
    return { ok: status === 200, status, json: async () => ({ candidates: [{ content: { parts: [{ text: typeof reply === 'string' ? reply : JSON.stringify(reply) }] } }] }) };
  });
  return calls;
};
afterEach(() => jest.restoreAllMocks());

describe('Without a Gemini key', () => {
  test('the matching sentence is quoted from its document, with the words marked', async () => {
    const { by, ai, answer, sources } = await ask('How many holidays do I get?');
    expect([by, ai, answer]).toEqual(['passages', 'off', null]);
    expect(sources[0].file_name).toBe('handbook.pdf');
    expect(sources[0].quote).toContain('28 days of paid holiday');
    expect(HANDBOOK).toContain(sources[0].quote);
    expect(sources[0].marks.map(([a, b]) => sources[0].quote.slice(a, b))).toEqual(['holiday']);
  });

  test('says that nothing was found instead of showing an unrelated passage', async () => {
    expect(await ask('What is the capital of France?')).toEqual({ by: 'none', ai: 'off', answer: null, sources: [] });
    // "team" alone is one word of four.
    expect((await ask('Which football team won yesterday evening in Madrid?')).by).toBe('none');
    expect(await ask('Anything?', { docsOverride: [] })).toEqual({ by: 'empty', answer: null, sources: [] });
  });

  test('rare words count more than common ones, and other scripts work', async () => {
    const many = [...Array(8)].map((_, i) => doc(`report-${i}.txt`, `The project report number ${i} about the project.`));
    const found = await ask('project zebra', { docsOverride: [...many, doc('zoo.txt', 'The zebra project started in May.')] });
    expect(found.sources[0].file_name).toBe('zoo.txt');
    const hindi = await ask('छुट्टी कितने दिन की है?', { docsOverride: [doc('hi.txt', 'कार्यालय सुबह खुलता है।\nछुट्टी के 28 दिन मिलते हैं।')] });
    expect(hindi.sources[0].quote).toContain('28');
  });

  test('a very long line is quoted around the match, at whole words', async () => {
    const line = `${'filler words here '.repeat(60)}the secret number is 42 ${'and more words '.repeat(60)}`;
    const { sources } = await ask('secret number', { docsOverride: [doc('long.txt', line)] });
    expect(sources[0].quote).toContain('secret number is 42');
    expect(sources[0].quote.length).toBeLessThanOrEqual(320);
    expect(line).toContain(` ${sources[0].quote} `);
  });
});

describe('With a Gemini key', () => {
  const question = 'How many holidays do I get?';

  test('the answer names its sources, and the quotes stand in the document', async () => {
    const calls = gemini({ found: true, answer: 'You get 28 days [1]. They expire on 31 March [1, 9].', quotes: [{ passage: 1, text: 'Unused days  expire on 31 march.' }] });
    const { by, answer, sources } = await ask(question, { apiKey: 'secret' });
    expect(by).toBe('ai');
    expect(answer).toBe('You get 28 days [1]. They expire on 31 March [1].'); // passage 9 does not exist
    expect(sources).toHaveLength(1);
    expect(sources[0].quote).toBe('Unused days expire on 31 March.');
    expect(calls[0].url).not.toContain('secret');
    expect(calls[0].prompt).toContain('28 days of paid holiday');
  });

  test('a quote that the AI made up is replaced by a real one', async () => {
    gemini({ found: true, answer: 'You get 40 days [1].', quotes: [{ passage: 1, text: 'Everybody gets 40 days of holiday.' }] });
    const { sources } = await ask(question, { apiKey: 'k' });
    expect(HANDBOOK).toContain(sources[0].quote);
    expect(sources[0].quote).not.toContain('40');
  });

  test.each([
    ['an answer without a source', { found: true, answer: 'You get 28 days.', quotes: [] }],
    ['something that is not JSON', 'Sure! You get 28 days.'],
  ])('%s is not shown; the passages are', async (_, reply) => {
    gemini(reply);
    expect(await ask(question, { apiKey: 'k' })).toMatchObject({ by: 'passages', ai: 'failed', answer: null });
  });

  test('says so when the AI finds no answer or cannot be reached', async () => {
    gemini({ found: false });
    const none = await ask(question, { apiKey: 'k' });
    expect(none).toMatchObject({ by: 'none', ai: 'used', answer: null });
    expect(none.sources[0].quote).toContain('holiday'); // the closest passages
    gemini({}, 400);
    expect(await ask(question, { apiKey: 'k' })).toMatchObject({ by: 'passages', ai: 'failed' });
  });
});

test('a stored document reads as it was, without the parts that are stored twice', () => {
  const text = [...Array(60)].map((_, i) => `Paragraph ${i}. ${'Some words about the topic. '.repeat(9)}`.trim()).join('\n\n');
  const stored = doc('long.txt', text);
  expect(stored.chunks.length).toBeGreaterThan(3);
  expect(textOf(stored)).toBe(text);
  for (const { text: passage, parts } of passagesOf(text)) {
    expect(text).toContain(passage);
    expect(passage.length).toBeLessThanOrEqual(900);
    expect(parts.at(-1).end).toBe(passage.length);
  }
});
