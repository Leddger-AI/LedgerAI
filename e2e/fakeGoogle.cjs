// The parts of Google this app uses, held in memory, for tests: the permission
// page, tokens, the calendar's event list with sync tokens, Gmail's sending, Meet's rooms,
// the Drive check and Gemini.
const http = require('node:http');

const EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
const fresh = () => ({
  email: 'calendar@example.invalid', scope: null, asked: EVENTS_SCOPE, pageSize: 2500,
  events: new Map(), version: 1, oldestToken: 1,
  tokenError: null, calendarStatus: 200, aiAnswers: null,
  driveStatus: 200, sendStatus: 200, aiKeyStatus: 200, sent: [],
  revoked: [], lists: [], aiRequests: [],
  meetStatus: 200, spaces: 0, calls: {}, // calls: { 'spaces/1': [name, …] }, people who are in the call now
});
let state = fresh();

/** Adds or changes events (by id) and any other part of the state. */
function setGoogle({ events = [], reset, ...rest }) {
  if (reset) state = { ...fresh(), ...(reset === 'calendar' && { calls: state.calls, spaces: state.spaces }) }; // other tests may be in a call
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
    back.search = new URLSearchParams({ code: `for ${state.asked}`, state: url.searchParams.get('state') });
    return [302, back.href];
  }
  if (url.pathname === '/token') {
    if (state.tokenError) return [400, { error: state.tokenError }];
    const [grant, code] = ['grant_type', 'code'].map((key) => new URLSearchParams(body).get(key));
    const asked = code?.startsWith('for ') ? code.slice(4) : state.asked;
    const idToken = `x.${Buffer.from(JSON.stringify({ email: state.email })).toString('base64url')}.x`;
    return [200, {
      access_token: 'fake-access', expires_in: 3600, scope: state.scope ?? asked,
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
  if (url.pathname.startsWith('/v2/')) return meet(req, url);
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

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
/** Rooms are spaces/1, spaces/2 …; a call lasts until it is ended. */
function meet(req, url) {
  if (req.headers.authorization !== 'Bearer fake-access') return [401, {}];
  if (state.meetStatus !== 200) return [state.meetStatus, { error: { message: 'made to fail' } }];
  const path = url.pathname.slice('/v2/'.length);
  if (path === 'spaces') {
    state.spaces += 1;
    const number = state.spaces + 26 * (Date.now() % 26 ** 4); // no two tests get the same room
    const code = Array.from({ length: 10 }, (_, i) => LETTERS[Math.floor(number / 26 ** i) % 26]).join('');
    return [200, { name: `spaces/${state.spaces}`, meetingUri: `https://meet.google.com/${code.slice(0, 3)}-${code.slice(3, 7)}-${code.slice(7)}` }];
  }
  if (path.endsWith(':endActiveConference')) {
    const call = state.calls[path.split(':')[0]];
    if (!call || call.ended) return [400, { error: { status: 'FAILED_PRECONDITION', message: 'No active conference' } }];
    call.ended = true;
    return [200, {}];
  }
  const times = { startTime: '2026-12-01T10:00:00Z' };
  if (path === 'conferenceRecords') {
    const space = /space\.name="([^"]+)"/.exec(url.searchParams.get('filter'))[1];
    const call = state.calls[space];
    return [200, call ? { conferenceRecords: [{ name: `conferenceRecords/${space.split('/')[1]}`, ...times, ...(call.ended && { endTime: '2026-12-01T10:40:00Z' }) }] } : {}];
  }
  const record = /^conferenceRecords\/(\d+)\/participants$/.exec(path);
  if (record) return [200, { participants: state.calls[`spaces/${record[1]}`].people.map((displayName) => ({ signedinUser: { displayName }, earliestStartTime: times.startTime })) }];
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
