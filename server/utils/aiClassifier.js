const { generateGeminiText } = require('./geminiClient');

// Used when a meeting can't be matched to any of the user's own projects.
const UNATTRIBUTED = 'Unattributed';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'about', 'meeting', 'call', 'sync',
  'review', 'weekly', 'daily', 'team', 'project', 'this', 'that', 'our', 'new',
]);

const tokenize = (text = '') => String(text)
  .toLowerCase()
  .split(/[^a-z0-9]+/)
  .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

/** Accepts project names or { name, code, description } objects. */
const normalizeProjects = (projects = []) => projects
  .map((p) => (typeof p === 'string' ? { name: p } : p))
  .filter((p) => p && typeof p.name === 'string' && p.name.trim())
  .map((p) => ({ name: p.name.trim(), code: p.code || '', description: p.description || '' }));

/**
 * Maps the model's answer back to one of the user's projects. Models often
 * echo the list format ("Mobile App (APP-02)"), change case, or answer with
 * the code, so compare loosely — but never accept a name that isn't the
 * user's own project.
 */
function matchProject(answer, projects) {
  const a = String(answer || '').trim().toLowerCase();
  if (!a || a === UNATTRIBUTED.toLowerCase()) return null;
  const stripped = a.replace(/\s*\([^)]*\)\s*$/, '').trim(); // drop trailing "(CODE)"
  return projects.find((p) => {
    const name = p.name.toLowerCase();
    const code = (p.code || '').toLowerCase();
    return name === a || name === stripped || (code && (code === a || code === stripped));
  }) || null;
}

const unattributed = (reasoning, source = 'heuristic') => ({
  project_name: UNATTRIBUTED,
  confidence_score: 0,
  reasoning,
  source,
});

/**
 * Keyword fallback used when there is no Gemini key or the API fails.
 * Matches words from the meeting against the user's OWN project names,
 * codes and descriptions — there are no built-in sample projects.
 */
function fallbackClassifyMeeting(title = '', description = '', projects = []) {
  const list = normalizeProjects(projects);
  if (list.length === 0) return unattributed('You have no projects yet, so this meeting needs a project from you.');

  const meetingWords = new Set(tokenize(`${title} ${description}`));
  const meetingText = `${title} ${description}`.toLowerCase();
  let best = null;
  for (const p of list) {
    let score = 0;
    // Strong signals: the project name or code appears in the meeting text
    if (meetingText.includes(p.name.toLowerCase())) score += 5;
    if (p.code && meetingText.includes(p.code.toLowerCase())) score += 5;
    // Weaker signals: shared words with the name and description
    for (const w of tokenize(p.name)) if (meetingWords.has(w)) score += 2;
    for (const w of tokenize(p.description)) if (meetingWords.has(w)) score += 1;
    if (score > 0 && (!best || score > best.score)) best = { project: p, score };
  }

  if (!best) return unattributed('No words matched any of your projects; please choose one.');
  const confidence = Math.min(90, 40 + best.score * 8);
  return {
    project_name: best.project.name,
    confidence_score: confidence,
    reasoning: `Matched words from your project "${best.project.name}".`,
    source: 'heuristic',
  };
}

/**
 * Suggests which of the user's projects a meeting belongs to, using Gemini
 * when a key is available and the keyword fallback otherwise.
 *
 * @param {object} params
 * @param {string} params.title
 * @param {string} [params.description]
 * @param {number} [params.durationMinutes]
 * @param {number} [params.attendeesCount]
 * @param {string} [params.apiKey]
 * @param {Array<string|{name:string,code?:string,description?:string}>} [params.projects] the user's projects
 * @returns {Promise<{project_name: string, confidence_score: number, reasoning: string, source: 'gemini'|'heuristic'}>}
 */
async function classifyMeeting({
  title = '',
  description = '',
  durationMinutes = 60,
  attendeesCount = 1,
  apiKey = process.env.GEMINI_API_KEY,
  projects = [],
} = {}) {
  const list = normalizeProjects(projects);
  // Nothing to choose from: skip the AI call entirely (fast, no guessing)
  if (list.length === 0) return fallbackClassifyMeeting(title, description, list);

  const key = (apiKey || '').trim();
  if (!key) return fallbackClassifyMeeting(title, description, list);

  const prompt = [
    'Assign this calendar meeting to the most fitting project from the list below.',
    'Projects:',
    ...list.map((p) => `- ${p.name}${p.code ? ` (${p.code})` : ''}${p.description ? `: ${p.description}` : ''}`),
    'Rules:',
    `- Answer with exactly one project name from the list, or "${UNATTRIBUTED}" if none fits.`,
    '- confidence_score is an integer from 0 to 100.',
    `Title: ${title}`,
    `Description: ${description || 'N/A'}`,
    `Duration: ${durationMinutes} minutes`,
    `Attendees: ${attendeesCount}`,
  ].join('\n');

  try {
    const result = await generateGeminiText({
      prompt,
      systemInstruction: 'Respond strictly in JSON matching schema: {"project_name": string, "confidence_score": integer, "reasoning": string}.',
      responseMimeType: 'application/json',
      temperature: 0.1,
      apiKey: key,
    });
    if (!result?.text) return fallbackClassifyMeeting(title, description, list);

    const parsed = JSON.parse(result.text);
    const match = matchProject(parsed.project_name, list);
    if (!match) {
      return unattributed(String(parsed.reasoning || 'No project fits this meeting.'), 'gemini');
    }
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence_score) || 50)));
    return {
      project_name: match.name,
      confidence_score: score,
      reasoning: String(parsed.reasoning || `Classified by ${result.model}.`),
      source: 'gemini',
    };
  } catch {
    return fallbackClassifyMeeting(title, description, list);
  }
}

module.exports = {
  UNATTRIBUTED,
  classifyMeeting,
  fallbackClassifyMeeting,
};
