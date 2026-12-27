// Read-only Google Calendar access: permission, tokens and the events list.
// Kept apart from signing in and from Google Drive, so each can be connected
// and disconnected on its own.
const crypto = require('crypto');
const CalendarConnection = require('../models/CalendarConnection');
const { encrypt, decrypt, hmacHash } = require('./crypto');

const EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
const SCOPES = [EVENTS_SCOPE, 'https://www.googleapis.com/auth/userinfo.email'];
const STATE_MAX_AGE = 10 * 60_000;

// Tests run against a stand-in for Google. Ignored in production.
const google = (host, path) => `${(process.env.NODE_ENV !== 'production' && process.env.TEST_GOOGLE_URL) || `https://${host}`}${path}`;

class ReconnectNeeded extends Error { name = 'ReconnectNeeded'; }
class SyncTokenExpired extends Error {}

const isConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

function redirectUri() {
  if (process.env.GOOGLE_CALENDAR_REDIRECT_URI) return process.env.GOOGLE_CALENDAR_REDIRECT_URI;
  return `${process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`}/api/google-calendar/callback`;
}

// Ties the permission page to the person who opened it. `kind` keeps it from
// being used for another connection.
function signState(ownerUid, kind = 'calendar') {
  const payload = `${kind}.${Buffer.from(ownerUid).toString('base64url')}.${Date.now()}`;
  return `${payload}.${hmacHash(`google:${payload}`)}`;
}

function isStateFor(state, ownerUid, kind = 'calendar') {
  const [purpose, uid, time, signature, ...rest] = String(state || '').split('.');
  if (purpose !== kind || !uid || !time || !signature || rest.length) return false;
  const expected = hmacHash(`google:${kind}.${uid}.${time}`);
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  return Buffer.from(uid, 'base64url').toString() === ownerUid && Date.now() - Number(time) < STATE_MAX_AGE;
}

function permissionUrl(ownerUid, kind = 'calendar', scopes = SCOPES) {
  return google('accounts.google.com', `/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state: signState(ownerUid, kind),
  })}`);
}

async function tokenRequest(fields) {
  const response = await fetch(google('oauth2.googleapis.com', '/token'), {
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...fields }),
  });
  const body = await response.json().catch(() => ({}));
  if (body.error === 'invalid_grant') throw new ReconnectNeeded('Google no longer accepts this connection.');
  if (!response.ok) throw new Error(`Google refused the sign-in request (${body.error || response.status})`);
  return body;
}

const expiry = seconds => new Date(Date.now() + (Number(seconds) || 0) * 1000);

// The email inside Google's signed answer. It came straight from Google over
// HTTPS, so its signature does not need checking again.
function emailFrom(idToken) {
  try { return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()).email || null; }
  catch { return null; }
}

/**
 * Finishes connecting. `granted` is false if calendar access was unticked;
 * `replaced` is true if a different Google account was connected before.
 */
async function connect(ownerUid, code) {
  const tokens = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() });
  if (!String(tokens.scope || '').split(' ').includes(EVENTS_SCOPE)) return { granted: false };
  if (!tokens.refresh_token) throw new Error('Google did not return a lasting permission.');
  const googleEmail = emailFrom(tokens.id_token);
  const before = await CalendarConnection.findOneAndReplace({ ownerUid }, {
    ownerUid,
    googleEmail,
    connectedAt: new Date(),
    accessToken: encrypt(tokens.access_token),
    refreshToken: encrypt(tokens.refresh_token),
    tokenExpiry: expiry(tokens.expires_in),
  }, { upsert: true });
  return { granted: true, replaced: Boolean(before && before.googleEmail !== googleEmail) };
}

async function accessToken(connection, Model = CalendarConnection) {
  if (connection.accessToken && connection.tokenExpiry > new Date(Date.now() + 60_000)) return decrypt(connection.accessToken);
  const tokens = await tokenRequest({ grant_type: 'refresh_token', refresh_token: decrypt(connection.refreshToken) });
  await Model.updateOne({ _id: connection._id }, {
    accessToken: encrypt(tokens.access_token), tokenExpiry: expiry(tokens.expires_in),
  });
  return tokens.access_token;
}

/**
 * Every event in the window, or only the changes since `syncToken`.
 * Google remembers the window inside the sync token.
 */
async function listEvents(connection, { syncToken, timeMin, timeMax }) {
  const token = await accessToken(connection);
  const events = [];
  let pageToken;
  for (;;) {
    const query = new URLSearchParams({ singleEvents: 'true', maxResults: '2500', eventTypes: 'default' });
    if (syncToken) query.set('syncToken', syncToken);
    else { query.set('timeMin', timeMin.toISOString()); query.set('timeMax', timeMax.toISOString()); }
    if (pageToken) query.set('pageToken', pageToken);
    const response = await fetch(google('www.googleapis.com', `/calendar/v3/calendars/primary/events?${query}`), {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 410) throw new SyncTokenExpired('Google asked for a fresh start.');
    if (response.status === 401) throw new ReconnectNeeded('Google no longer accepts this connection.');
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Google Calendar answered ${response.status}: ${body.error?.message || 'no details'}`);
    events.push(...(body.items || []));
    if (body.nextSyncToken) return { events, syncToken: body.nextSyncToken };
    if (!body.nextPageToken) throw new Error('Google Calendar sent an incomplete list.');
    pageToken = body.nextPageToken;
  }
}

/**
 * Withdraws a permission at Google. Google then takes back everything this Google
 * account ever allowed LedgerAI, so while the person still uses the account here for
 * something else, the token is only forgotten. `all`: the whole account is deleted.
 */
async function withdraw(ownerUid, { googleEmail, refreshToken }, all) {
  const others = all ? [] : await Promise.all([
    CalendarConnection.exists({ ownerUid, googleEmail }), require('../models/MeetConnection').exists({ ownerUid, googleEmail }),
    require('../models/GoogleDriveToken').exists({ ownerUid, googleEmail }),
    require('../models/EmailAccount').exists({ ownerUid, email: googleEmail, authMethod: 'oauth2', clientId: null }),
  ]);
  if (others.some(Boolean)) return;
  try {
    await fetch(google('oauth2.googleapis.com', '/revoke'), {
      method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ token: decrypt(refreshToken) }),
    });
  } catch (error) {
    console.warn('A Google permission could not be withdrawn:', error.message);
  }
}

/** Forgets the connection, and withdraws the permission. */
async function disconnect(ownerUid, all = false) {
  const connection = await CalendarConnection.findOneAndDelete({ ownerUid }).lean();
  if (connection) await withdraw(ownerUid, connection, all);
}

module.exports = {
  ReconnectNeeded, SyncTokenExpired, EVENTS_SCOPE, google, redirectUri, tokenRequest, emailFrom, expiry,
  accessToken, withdraw, isConfigured, signState, isStateFor, permissionUrl, connect, listEvents, disconnect,
};
