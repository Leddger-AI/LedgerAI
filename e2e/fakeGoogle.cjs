// The parts of Google this app uses, held in memory, for tests: the permission
// page, tokens, the calendar's event list with sync tokens, Gmail's sending,
// the Drive check and Gemini.
const http = require('node:http');

const EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
const fresh = () => ({
  email: 'calendar@example.invalid', scope: null, asked: EVENTS_SCOPE, pageSize: 2500,
  events: new Map(), version: 1, oldestToken: 1,
  tokenError: null, calendarStatus: 200, aiAnswers: null,
  driveStatus: 200, sendStatus: 200, aiKeyStatus: 200, sent: [],
  revoked: [], lists: [], aiRequests: [],
});
let state = fresh();

/** Adds or changes events (by id) and any other part of the state. */
function setGoogle({ events = [], reset, ...rest }) {
  if (reset) state = fresh();
  Object.assign(state, rest);
  if (events.length) state.version += 1;
  for (const event of events) state.events.set(event.id, { ...event, version: state.version });
}

const isIn = (event, min, max) => event.status !== 'cancelled'
  && new Date(event.end.dateTime || event.end.date) > new Date(min) && new Date(event.start.dateTime || event.start.date) < new Date(max);

function listEvents(query) {
  const syncToken = query.get('syncToken');
  // Google refuses these together; the real service answers 400.
  if (syncToken && (query.has('timeMin') || query.has('timeMax'))) return [400, { error: { message: 'syncToken with a window' } }];
  if (syncToken && Number(syncToken) < state.oldestToken) return [410, { error: { message: 'Sync token is no longer valid' } }];
  const found = [...state.events.values()].filter(event => (syncToken
    ? event.version > Number(syncToken) : isIn(event, query.get('timeMin'), query.get('timeMax'))));
  const start = Number(query.get('pageToken')) || 0;
  const next = start + state.pageSize;
  // A cancelled event comes with little more than its ID.
  const items = found.slice(start, next).map(({ version: _version, ...event }) => (event.status === 'cancelled' ? { id: event.id, status: 'cancelled' } : event));
  return [200, { items, ...(next < found.length ? { nextPageToken: String(next) } : { nextSyncToken: String(state.version) }) }];
}

function answer(req, url, body) {
  if (url.pathname === '/__set') { setGoogle(JSON.parse(body)); return [200, {}]; }
  if (url.pathname === '/__state') return [200, { revoked: state.revoked, lists: state.lists, aiRequests: state.aiRequests, sent: state.sent }];
  if (url.pathname === '/o/oauth2/v2/auth') { // as if the person agreed
    state.asked = url.searchParams.get('scope');
    const back = new URL(url.searchParams.get('redirect_uri'));
    back.search = new URLSearchParams({ code: 'fake-code', state: url.searchParams.get('state') });
    return [302, back.href];
  }
  if (url.pathname === '/token') {
    if (state.tokenError) return [400, { error: state.tokenError }];
    const grant = new URLSearchParams(body).get('grant_type');
    const idToken = `x.${Buffer.from(JSON.stringify({ email: state.email })).toString('base64url')}.x`;
    return [200, {
      access_token: 'fake-access', expires_in: 3600, scope: state.scope ?? state.asked,
      ...(grant === 'authorization_code' && { refresh_token: 'fake-refresh', id_token: idToken }),
    }];
  }
  if (url.pathname === '/revoke') { state.revoked.push(new URLSearchParams(body).get('token')); return [200, {}]; }
  if (url.pathname === '/calendar/v3/calendars/primary/events') {
    if (req.headers.authorization !== 'Bearer fake-access') return [401, {}];
    if (state.calendarStatus !== 200) return [state.calendarStatus, { error: { message: 'made to fail' } }];
    state.lists.push(Object.fromEntries(url.searchParams));
    return listEvents(url.searchParams);
  }
  if (url.pathname === '/gmail/v1/users/me/messages/send') {
    if (state.sendStatus !== 200) return [state.sendStatus, { error: { message: 'made to fail' } }];
    state.sent.push(Buffer.from(JSON.parse(body).raw, 'base64url').toString());
    return [200, { id: `sent-${state.sent.length}` }];
  }
  if (url.pathname === '/drive/v3/about') return [state.driveStatus, { user: { emailAddress: 'drive@example.invalid' } }];
  if (url.pathname.startsWith('/v1beta/models/')) {
    const request = JSON.parse(body);
    state.aiRequests.push({ path: url.pathname, body: request });
    const prompt = request.contents[0].parts[0].text;
    if (prompt.startsWith('Reply with the word OK')) return state.aiKeyStatus === 200 ? [200, { candidates: [{ content: { parts: [{ text: 'OK' }] } }] }] : [state.aiKeyStatus, {}];
    if (prompt.startsWith('Answer the question')) return answerQuestion(prompt);
    if (!state.aiAnswers) return [500, {}];
    const { projects, meetings } = JSON.parse(request.contents[0].parts[0].text);
    const replies = meetings.map(({ number, title }) => {
      const [name, confidence] = state.aiAnswers[title] || [];
      return { meeting: number, project: projects.findIndex(project => project.name === name), confidence: confidence || 0 };
    });
    return [200, { candidates: [{ content: { parts: [{ text: JSON.stringify(replies) }] } }] }];
  }
  return [404, {}];
}

/** Answers from the first passage. "nothing" in the question: no answer; "broken": the service fails. */
function answerQuestion(prompt) {
  const question = /^Question: (.*)$/m.exec(prompt)[1];
  if (question.includes('broken')) return [500, {}];
  const [, passage] = /^Passage 1, from .*:\n([\s\S]*?)(?:\n\nPassage 2, from|$(?![\s\S]))/m.exec(prompt);
  const quote = passage.split(/(?<=[.!?])\s+/)[0];
  const reply = question.includes('nothing') ? { found: false } : { found: true, answer: `In short: ${quote} [1]`, quotes: [{ passage: 1, text: quote }] };
  return [200, { candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] }];
}

function startFakeGoogle(port) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const [status, value] = answer(req, new URL(req.url, `http://${req.headers.host}`), body);
      if (status === 302) { res.writeHead(302, { Location: value }); return res.end(); }
      res.writeHead(status, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(value));
    });
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}

module.exports = { startFakeGoogle, setGoogle, googleState: () => state, EVENTS_SCOPE };
