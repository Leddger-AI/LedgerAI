// The small part of Supabase this app uses, held in memory, for browser tests.
// Speaks the same HTTP as the real service so the real client libraries run.
const http = require('node:http');
const { randomUUID } = require('node:crypto');

const USER_ID = '11111111-1111-4111-8111-111111111111';
const TOKEN = 'e2e-access-token';
// One account each, so test files with their own data can run beside the others.
const ACCOUNTS = {
  layout: { id: '99999999-9999-4999-8999-999999999999', token: 'e2e-layout-token' },
  accessibility: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', token: 'e2e-accessibility-token' },
};
const USERS = { [TOKEN]: USER_ID, ...Object.fromEntries(Object.values(ACCOUNTS).map(({ id, token }) => [token, id])) };

const googleIdentity = () => [{ identity_id: 'identity-google', id: 'g1', user_id: USER_ID, provider: 'google' }];
const state = { tables: {}, requests: [], identities: googleIdentity() };

// Replaces one user's rows. Requests and identities are only used by USER_ID.
function reset(userId, tables) {
  for (const table of new Set([...Object.keys(state.tables), ...Object.keys(tables)])) {
    const others = (state.tables[table] || []).filter(row => row.user_id !== userId);
    state.tables[table] = [...(tables[table] || []), ...others];
  }
  if (userId === USER_ID) Object.assign(state, { requests: [], identities: googleIdentity() });
}

const user = id => ({
  id, aud: 'authenticated', role: 'authenticated', email: 'e2e@example.invalid',
  user_metadata: { full_name: 'E2E User' }, app_metadata: {}, identities: state.identities,
  created_at: '2026-01-01T00:00:00Z',
});

const operators = {
  eq: (a, b) => String(a) === b,
  neq: (a, b) => String(a) !== b,
  gt: (a, b) => a != null && String(a) > b,
  gte: (a, b) => a != null && String(a) >= b,
  lt: (a, b) => a != null && String(a) < b,
  lte: (a, b) => a != null && String(a) <= b,
  is: (a, b) => String(a ?? null) === b,
  in: (a, b) => b.slice(1, -1).split(',').map(v => v.replace(/^"|"$/g, '')).includes(String(a)),
};
const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function matcher(params) {
  const tests = [...params].filter(([key]) => !NOT_FILTERS.has(key)).map(([column, raw]) => {
    const dot = raw.indexOf('.');
    const operator = operators[raw.slice(0, dot)];
    if (!operator) throw new Error(`fakeSupabase: unsupported filter ${column}=${raw}`);
    return row => operator(row[column], raw.slice(dot + 1));
  });
  return row => tests.every(test => test(row));
}

function rest(req, url, body) {
  const table = url.pathname.split('/')[3];
  const rows = state.tables[table] ||= [];
  const matches = matcher(url.searchParams);
  if (req.method === 'GET' || req.method === 'HEAD') {
    const order = url.searchParams.get('order');
    const found = rows.filter(matches);
    if (order) {
      const [column, direction] = order.split('.');
      found.sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (direction === 'desc' ? -1 : 1));
    }
    return found.slice(0, Number(url.searchParams.get('limit')) || undefined);
  }
  if (req.method === 'POST') {
    const conflict = (url.searchParams.get('on_conflict') || 'id').split(',');
    return [].concat(body).map(input => {
      const existing = (req.headers.prefer || '').includes('merge-duplicates')
        && rows.find(row => conflict.every(column => row[column] === input[column]));
      if (existing) return Object.assign(existing, input);
      const row = { id: randomUUID(), created_at: new Date().toISOString(), ...input };
      rows.push(row);
      return row;
    });
  }
  const found = rows.filter(matches);
  if (req.method === 'PATCH') found.forEach(row => Object.assign(row, body));
  if (req.method === 'DELETE') state.tables[table] = rows.filter(row => !found.includes(row));
  return found;
}

function handle(req, res, body) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const send = (status, value) => {
    res.writeHead(status, {
      'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    });
    res.end(value === undefined ? '' : JSON.stringify(value));
  };
  if (req.method === 'OPTIONS') return send(204);

  // Controls used by the tests themselves.
  if (url.pathname === '/__reset') { reset(body.userId, body.tables); return send(200, {}); }
  if (url.pathname === '/__state') {
    const mine = rows => rows.filter(row => row.user_id === USER_ID);
    return send(200, { ...state, tables: Object.fromEntries(Object.entries(state.tables).map(([name, rows]) => [name, mine(rows)])) });
  }

  if (url.pathname.startsWith('/auth/v1/')) {
    state.requests.push(`${req.method} ${url.pathname}${url.search}`);
    const signedIn = USERS[(req.headers.authorization || '').replace('Bearer ', '')];
    if (url.pathname === '/auth/v1/user') {
      return signedIn ? send(200, user(signedIn)) : send(401, { code: 401, msg: 'invalid token' });
    }
    if (url.pathname === '/auth/v1/user/identities/authorize') {
      const provider = url.searchParams.get('provider');
      // As if the person agreed on the provider's page.
      if (signedIn === USER_ID) state.identities.push({ identity_id: `identity-${provider}`, id: provider, user_id: USER_ID, provider });
      return signedIn ? send(200, { url: `http://${req.headers.host}/provider-page` }) : send(401, { msg: 'signed out' });
    }
    if (url.pathname.startsWith('/auth/v1/user/identities/') && req.method === 'DELETE') {
      const id = url.pathname.split('/').pop();
      if (!state.identities.some(identity => identity.identity_id === id)) return send(404, { msg: 'Identity not found' });
      state.identities = state.identities.filter(identity => identity.identity_id !== id);
      return send(200, {});
    }
    return send(200, {});
  }
  if (url.pathname.startsWith('/rest/v1/')) {
    const rows = rest(req, url, body);
    if ((req.headers.accept || '').includes('vnd.pgrst.object')) {
      return rows.length === 1 ? send(200, rows[0])
        : send(406, { code: 'PGRST116', message: 'JSON object requested', details: `The result contains ${rows.length} rows` });
    }
    return send(req.method === 'POST' ? 201 : 200, rows);
  }
  return send(200, {});
}

function startFakeSupabase(port) {
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      try { handle(req, res, raw ? JSON.parse(raw) : {}); }
      catch (error) { console.error(error); res.writeHead(500); res.end(JSON.stringify({ message: error.message })); }
    });
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}

module.exports = { startFakeSupabase, USER_ID, TOKEN, ACCOUNTS };
