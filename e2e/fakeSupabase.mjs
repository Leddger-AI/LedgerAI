// In-memory stand-in for the parts of Supabase (GoTrue + PostgREST) that the
// app uses, so browser tests never touch a real project. Not a full emulator:
// unsupported requests fail loudly with 501 instead of pretending to work.
import http from 'node:http';
import { randomUUID } from 'node:crypto';

export const USERS = {
  'owner@e2e.test': { id: '11111111-1111-4111-8111-111111111111', password: 'owner-pass' },
  'other@e2e.test': { id: '22222222-2222-4222-8222-222222222222', password: 'other-pass' },
  // Never written to by the journeys, so page checks see a stable empty account
  'pages@e2e.test': { id: '33333333-3333-4333-8333-333333333333', password: 'pages-pass' },
  'filled@e2e.test': { id: '44444444-4444-4444-8444-444444444444', password: 'filled-pass' },
  'files@e2e.test': { id: '55555555-5555-4555-8555-555555555555', password: 'files-pass' },
  'today@e2e.test': { id: '77777777-7777-4777-8777-777777777777', password: 'today-pass' },
  'time@e2e.test': { id: '88888888-8888-4888-8888-888888888888', password: 'time-pass' },
  'hiring@e2e.test': { id: '99999999-9999-4999-8999-999999999999', password: 'hiring-pass' },
  'forms@e2e.test': { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', password: 'forms-pass' },
  'email@e2e.test': { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', password: 'email-pass' },
  'insights@e2e.test': { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', password: 'insights-pass' },
  'knowledge@e2e.test': { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', password: 'knowledge-pass' },
  'settings@e2e.test': { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', password: 'settings-pass' },
  'leaving@e2e.test': { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', password: 'leaving-pass' },
  'goodbye@e2e.test': { id: 'abababab-abab-4bab-8bab-abababababab', password: 'goodbye-pass' },
  'unconfirmed@e2e.test': { id: '12121212-1212-4212-8212-121212121212', password: 'unconfirmed-pass', unconfirmed: true },
  'recruiter@e2e.test': { id: '13131313-1313-4313-8313-131313131313', password: 'recruiter-pass' },
  'applicant@e2e.test': { id: '14141414-1414-4414-8414-141414141414', password: 'applicant-pass' },
  'importer@e2e.test': { id: '15151515-1515-4515-8515-151515151515', password: 'importer-pass' },
  'frame@e2e.test': { id: '66666666-6666-4666-8666-666666666666', password: 'frame-pass' },
  'keys@e2e.test': { id: '16161616-1616-4616-8616-161616161616', password: 'keys-pass' },
  'speed@e2e.test': { id: '17171717-1717-4717-8717-171717171717', password: 'speed-pass' },
  'examples@e2e.test': { id: '18181818-1818-4818-8818-181818181818', password: 'examples-pass' },
  'meet@e2e.test': { id: '19191919-1919-4919-8919-191919191919', password: 'meet-pass' },
};

// Column defaults and NOT NULL columns from server/supabase_schema.sql
const now = () => new Date().toISOString();
const TABLES = {
  profiles: { defaults: () => ({ departments: [], timezone: null }), required: ['id'] },
  form_drafts: { defaults: () => ({ status: 'draft', updated_at: now() }), required: ['draft_id', 'user_id'] },
  form_submissions: { defaults: () => ({ submitted_at: now() }), required: ['submission_id'] },
  meetings: { defaults: () => ({ attendees: [], requires_human_review: false, source: 'manual' }), required: ['user_id', 'title'] },
  alerts: { defaults: () => ({ resolved: false }), required: ['user_id'] },
  candidates: { defaults: () => ({ status: 'new', updated_at: now() }), required: ['user_id'] },
  email_send_log: { defaults: () => ({ status: 'sent', sent_at: now() }), required: ['user_id'] },
  otp_challenges: { defaults: () => ({ attempts: 0, last_sent_at: now() }), required: ['user_id'] },
};
const db = Object.fromEntries(Object.keys(TABLES).map((t) => [t, []]));

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const publicUser = (email) => ({
  id: USERS[email].id, aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: '2026-01-01T00:00:00Z',
  user_metadata: { full_name: email.split('@')[0] }, app_metadata: { provider: 'email' },
  identities: [{ id: email, identity_id: `email-${USERS[email].id}`, user_id: USERS[email].id, provider: 'email', identity_data: { email }, last_sign_in_at: now() }],
  created_at: '2026-01-01T00:00:00Z',
});
const sessionFor = (email) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USERS[email].id, email, exp })}.e2e`,
    refresh_token: `refresh:${email}`, token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: publicUser(email),
  };
};
const userFromToken = (header = '') => {
  try {
    const { email } = JSON.parse(Buffer.from(header.replace('Bearer ', '').split('.')[1], 'base64url'));
    return USERS[email] ? publicUser(email) : null;
  } catch { return null; }
};

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
const OPS = {
  eq: (a, b) => String(a) === b,
  neq: (a, b) => String(a) !== b,
  gt: (a, b) => a != null && a > b,
  gte: (a, b) => a != null && a >= b,
  lt: (a, b) => a != null && a < b,
  lte: (a, b) => a != null && a <= b,
  is: (a, b) => (b === 'null' ? a == null : String(a) === b),
  like: (a, b) => new RegExp(`^${b.replace(/\\?[%_]|[.*+?^${}()|[\]]/g, (c) => ({ '%': '.*', _: '.' }[c] || `\\${c.at(-1)}`))}$`, 's').test(String(a)),
  in: (a, b) => b.slice(1, -1).split(',').map((v) => v.replace(/^"|"$/g, '')).includes(String(a)),
};
const comparable = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : v);

function matcher(params) {
  const tests = [];
  for (const [col, expr] of params) {
    if (RESERVED.has(col)) continue;
    const negated = expr.startsWith('not.');
    const [, op, value] = /^([a-z]+)\.(.*)$/s.exec(negated ? expr.slice(4) : expr) || [];
    if (!OPS[op]) throw Object.assign(new Error(`Unsupported filter ${col}=${expr}`), { status: 501 });
    const ranged = ['gt', 'gte', 'lt', 'lte'].includes(op);
    tests.push((row) => negated !== (ranged ? OPS[op](comparable(row[col]), comparable(value)) : OPS[op](row[col], value)));
  }
  return (row) => tests.every((t) => t(row));
}

function insertRow(table, body) {
  const spec = TABLES[table];
  const row = { id: randomUUID(), created_at: now(), ...spec.defaults(), ...body };
  const missing = spec.required.find((c) => row[c] == null);
  if (missing) throw Object.assign(new Error(`null value in column "${missing}"`), { status: 400, code: '23502' });
  db[table].push(row);
  return row;
}

// Mirrors public.record_form_submission in application_candidate_migration.sql
function recordFormSubmission(p) {
  let candidate = null;
  if (p.p_is_application) {
    const email = p.p_email?.trim().toLowerCase() || null;
    candidate = email && db.candidates.find((c) => c.user_id === p.p_owner_id && c.normalized_email === email);
    candidate ||= insertRow('candidates', {
      user_id: p.p_owner_id, name: p.p_name?.trim() || null, email, normalized_email: email,
      status: email ? 'new' : 'needs_contact_review',
    });
  }
  insertRow('form_submissions', {
    submission_id: p.p_submission_id, draft_id: p.p_draft_id, user_id: p.p_owner_id,
    title: p.p_title, submitted_data: p.p_data, candidate_id: candidate?.id ?? null,
  });
  return [{ saved_submission_id: p.p_submission_id, saved_candidate_id: candidate?.id ?? null }];
}

function handleAuth(req, url, body) {
  const path = url.pathname.replace('/auth/v1', '');
  if (path === '/token') {
    if (url.searchParams.get('grant_type') === 'refresh_token') {
      const email = String(body.refresh_token).replace('refresh:', '');
      return USERS[email] ? [200, sessionFor(email)] : [400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }];
    }
    if (USERS[body.email]?.unconfirmed) return [400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' }];
    return USERS[body.email]?.password === body.password
      ? [200, sessionFor(body.email)]
      : [400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
  }
  // Like the real one: the same answer whether or not the address has an account.
  if (path === '/recover' || path === '/resend') return [200, {}];
  if (path === '/signup') {
    if (USERS[body.email]) return [422, { error_code: 'user_already_exists', msg: 'User already registered' }];
    return [200, { id: randomUUID(), aud: 'authenticated', email: body.email, confirmation_sent_at: now(), identities: [] }];
  }
  // The end of the link in a "reset password" email.
  if (path === '/e2e/recovery-link') {
    const { access_token, refresh_token, expires_in, expires_at } = sessionFor(url.searchParams.get('email'));
    return [200, { hash: new URLSearchParams({ access_token, refresh_token, expires_in, expires_at, token_type: 'bearer', type: 'recovery' }).toString() }];
  }
  if (path.startsWith('/admin/users/') && req.method === 'DELETE') {
    const email = Object.keys(USERS).find((one) => USERS[one].id === path.split('/').pop());
    delete USERS[email];
    return [200, {}];
  }
  if (path === '/user') {
    const user = userFromToken(req.headers.authorization);
    if (user && req.method === 'PUT') USERS[user.email].password = body.password;
    return user ? [200, user] : [401, { msg: 'invalid JWT' }];
  }
  if (path === '/logout') return [204, null];
  return [501, { msg: `Not emulated: ${path}` }];
}

function handleRest(req, url, body) {
  const table = url.pathname.replace('/rest/v1/', '');
  if (table === 'rpc/record_form_submission') return [200, recordFormSubmission(body)];
  if (!TABLES[table]) return [501, { message: `Not emulated: ${table}` }];

  const prefer = String(req.headers.prefer || '');
  const match = matcher(url.searchParams);
  let rows;
  if (req.method === 'POST') {
    const list = Array.isArray(body) ? body : [body];
    const keys = (url.searchParams.get('on_conflict') || 'id').split(',');
    rows = list.map((item) => {
      const existing = prefer.includes('resolution=')
        && db[table].find((r) => keys.every((k) => item[k] != null && r[k] === item[k]));
      if (!existing) return insertRow(table, item);
      return prefer.includes('merge-duplicates') ? Object.assign(existing, item) : existing;
    });
  } else {
    rows = db[table].filter(match);
    if (req.method === 'PATCH') rows.forEach((r) => Object.assign(r, body));
    if (req.method === 'DELETE') db[table] = db[table].filter((r) => !rows.includes(r));
  }

  const total = rows.length;
  const order = url.searchParams.get('order');
  if (order) {
    const [col, dir] = order.split(',')[0].split('.');
    rows = [...rows].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir === 'desc' ? -1 : 1));
  }
  const limit = url.searchParams.get('limit');
  const offset = Number(url.searchParams.get('offset')) || 0;
  // Like the real service, never more than 1,000 rows at once.
  rows = rows.slice(offset, offset + Math.min(Number(limit) || 1000, 1000));

  const headers = { 'content-range': `${total ? `0-${total - 1}` : '*'}/${prefer.includes('count=exact') ? total : '*'}` };
  if (req.method !== 'GET' && req.method !== 'HEAD' && !prefer.includes('return=representation')) return [204, null, headers];
  if (String(req.headers.accept).includes('vnd.pgrst.object')) {
    return rows.length === 1
      ? [200, rows[0], headers]
      : [406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows` }];
  }
  return [200, rows, headers];
}

export function startFakeSupabase(port) {
  const server = http.createServer(async (req, res) => {
    const cors = {
      'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
      'access-control-allow-methods': '*', 'access-control-expose-headers': '*',
    };
    const send = (status, payload, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...cors, ...headers });
      res.end(payload == null ? undefined : JSON.stringify(payload));
    };
    if (req.method === 'OPTIONS') return send(204, null);
    try {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/auth/v1')) return send(...handleAuth(req, url, body));
      if (url.pathname.startsWith('/rest/v1/')) return send(...handleRest(req, url, body));
      return send(501, { message: `Not emulated: ${url.pathname}` });
    } catch (error) {
      return send(error.status || 500, { code: error.code, message: error.message });
    }
  });
  return new Promise((resolve) => { server.listen(port, '127.0.0.1', () => resolve(server)); });
}
