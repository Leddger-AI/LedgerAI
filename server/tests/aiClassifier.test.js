const { classifyMeeting, fallbackClassifyMeeting, UNATTRIBUTED } = require('../utils/aiClassifier');

// The user's own projects — the classifier must never invent others.
const PROJECTS = [
  { name: 'Website Redesign', code: 'WEB-01', description: 'New landing page and design system' },
  { name: 'Mobile App', code: 'APP-02', description: 'iOS and Android release' },
];

describe('AI meeting attribution classifier', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('with no projects, the meeting is unattributed (no sample projects)', () => {
    const res = fallbackClassifyMeeting('Postgres migration', 'Review schema', []);
    expect(res.project_name).toBe(UNATTRIBUTED);
    expect(res.confidence_score).toBe(0);
  });

  test('heuristic matches a project named in the meeting title', () => {
    const res = fallbackClassifyMeeting('Website Redesign kickoff', '', PROJECTS);
    expect(res.project_name).toBe('Website Redesign');
    expect(res.confidence_score).toBeGreaterThanOrEqual(70);
    expect(res.source).toBe('heuristic');
  });

  test('heuristic matches a project code', () => {
    const res = fallbackClassifyMeeting('APP-02 bug triage', '', PROJECTS);
    expect(res.project_name).toBe('Mobile App');
  });

  test('heuristic matches description words with lower confidence', () => {
    const res = fallbackClassifyMeeting('Android release checklist', '', PROJECTS);
    expect(res.project_name).toBe('Mobile App');
    expect(res.confidence_score).toBeLessThan(70);
  });

  test('heuristic leaves unrelated meetings unattributed', () => {
    const res = fallbackClassifyMeeting('Quick catchup', 'Random chat', PROJECTS);
    expect(res.project_name).toBe(UNATTRIBUTED);
    expect(res.confidence_score).toBe(0);
  });

  test('does not call Gemini when the user has no projects', async () => {
    global.fetch = jest.fn();
    const res = await classifyMeeting({ title: 'Anything', apiKey: 'test-gemini-key', projects: [] });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(res.project_name).toBe(UNATTRIBUTED);
  });

  test('uses Gemini with the user projects and sends the key in a header', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ project_name: 'Mobile App', confidence_score: 94, reasoning: 'Release planning.' }) }] } }],
      }),
    });

    const res = await classifyMeeting({ title: 'Release planning', apiKey: 'test-gemini-key', projects: PROJECTS });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).not.toContain('test-gemini-key');
    expect(init.headers['x-goog-api-key']).toBe('test-gemini-key');
    expect(init.signal).toBeDefined();
    expect(JSON.parse(init.body).contents[0].parts[0].text).toContain('Website Redesign');
    expect(res.source).toBe('gemini');
    expect(res.project_name).toBe('Mobile App');
    expect(res.confidence_score).toBe(94);
  });

  test.each([
    ['Mobile App (APP-02)'],
    ['mobile app'],
    ['APP-02'],
  ])('accepts the model echoing the project as "%s"', async (answer) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ project_name: answer, confidence_score: 90 }) }] } }],
      }),
    });
    const res = await classifyMeeting({ title: 'Release planning', apiKey: 'test-gemini-key', projects: PROJECTS });
    expect(res.project_name).toBe('Mobile App');
    expect(res.confidence_score).toBe(90);
  });

  test('a Gemini answer outside the user projects becomes unattributed', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ project_name: 'Project Phoenix', confidence_score: 90 }) }] } }],
      }),
    });
    const res = await classifyMeeting({ title: 'Something', apiKey: 'test-gemini-key', projects: PROJECTS });
    expect(res.project_name).toBe(UNATTRIBUTED);
    expect(res.confidence_score).toBe(0);
  });

  test('falls back to the keyword matcher when every Gemini model fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    const res = await classifyMeeting({ title: 'WEB-01 design review', apiKey: 'test-gemini-key', projects: PROJECTS });
    expect(res.source).toBe('heuristic');
    expect(res.project_name).toBe('Website Redesign');
  });

  test('a timed-out model is skipped instead of hanging', async () => {
    global.fetch = jest.fn().mockRejectedValue(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
    const res = await classifyMeeting({ title: 'Mobile App standup', apiKey: 'test-gemini-key', projects: PROJECTS });
    expect(res.source).toBe('heuristic');
    expect(res.project_name).toBe('Mobile App');
  });
});
