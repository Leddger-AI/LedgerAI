// Google Meet rooms in the recruiter's own Google account. The permission covers
// only rooms made here: no other meeting of theirs can be seen or ended.
const MeetConnection = require('../models/MeetConnection');
const { encrypt } = require('./crypto');
const { ReconnectNeeded, accessToken, emailFrom, expiry, google, permissionUrl, redirectUri, tokenRequest, withdraw } = require('./googleCalendar');
const { InvalidRequest } = require('./route');

const MEET_SCOPE = 'https://www.googleapis.com/auth/meetings.space.created';
const SCOPES = [MEET_SCOPE, 'https://www.googleapis.com/auth/userinfo.email'];
const RECONNECT = 'Google no longer accepts the Google Meet connection. Connect it again under Settings, Integrations.';

const meetUrl = (ownerUid) => permissionUrl(ownerUid, 'meet', SCOPES);

/** Saves the permission. False if the Meet box was left unticked on Google's page. */
async function connectMeet(ownerUid, code) {
  const tokens = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() });
  if (!tokens.refresh_token || !String(tokens.scope || '').split(' ').includes(MEET_SCOPE)) return false;
  await MeetConnection.findOneAndReplace({ ownerUid }, {
    ownerUid, googleEmail: emailFrom(tokens.id_token), connectedAt: new Date(),
    accessToken: encrypt(tokens.access_token), refreshToken: encrypt(tokens.refresh_token), tokenExpiry: expiry(tokens.expires_in),
  }, { upsert: true });
  return true;
}

/** One request to Google Meet as this person. */
async function meet(ownerUid, path, { method = 'GET', body } = {}) {
  const connection = await MeetConnection.findOne({ ownerUid });
  if (!connection) throw Object.assign(new InvalidRequest('Connect Google Meet first.', 409), { code: 'meet_not_connected' });
  let response;
  try {
    const token = await accessToken(connection, MeetConnection);
    response = await fetch(google('meet.googleapis.com', `/v2/${path}`), {
      method, signal: AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(method === 'POST' && { body: JSON.stringify(body || {}) }),
    });
    if (response.status === 401) throw new ReconnectNeeded(RECONNECT);
  } catch (error) {
    if (!(error instanceof ReconnectNeeded)) throw error;
    await MeetConnection.updateOne({ _id: connection._id }, { needsReconnect: true });
    throw Object.assign(new InvalidRequest(RECONNECT, 409), { code: 'meet_not_connected' });
  }
  const answer = await response.json().catch(() => ({}));
  if (response.ok) return answer;
  console.warn(`Google Meet answered ${response.status}: ${answer.error?.message || 'no details'}`);
  throw Object.assign(new Error(`Google Meet answered ${response.status}`), { status: response.status, reason: answer.error?.status });
}

/** A new room: { url, space }. */
async function createRoom(ownerUid) {
  try {
    const { name, meetingUri } = await meet(ownerUid, 'spaces', { method: 'POST' });
    return { url: meetingUri, space: name };
  } catch (error) {
    if (error instanceof InvalidRequest) throw error;
    throw new InvalidRequest(error.status === 429 ? 'Google allows only a few new meetings a minute. Wait a minute and try again.'
      : 'Google Meet could not make a meeting just now. Try again, or use your own link.', 502);
  }
}

/** Ends the call for everybody who is in it. False if nobody was. */
async function endCall(ownerUid, space) {
  try {
    await meet(ownerUid, `${space}:endActiveConference`, { method: 'POST' });
    return true;
  } catch (error) {
    if (error.status === 400 || error.status === 404) return false;
    if (error instanceof InvalidRequest) throw error;
    throw new InvalidRequest('Google Meet could not end the call. End it in the call itself.', 502);
  }
}

const nameOf = (p) => p.signedinUser?.displayName || p.anonymousUser?.displayName || p.phoneUser?.displayName || 'Somebody';

/** Who was in the calls of a room, the newest call first. Google keeps this for 30 days. */
async function callsOf(ownerUid, space) {
  try {
    const { conferenceRecords = [] } = await meet(ownerUid, `conferenceRecords?${new URLSearchParams({ filter: `space.name="${space}"`, pageSize: '10' })}`);
    return await Promise.all(conferenceRecords.map(async ({ name, startTime, endTime }) => {
      const { participants = [] } = await meet(ownerUid, `${name}/participants?pageSize=100`);
      return {
        startedAt: startTime, endedAt: endTime || null,
        people: participants.map((p) => ({ name: nameOf(p), joinedAt: p.earliestStartTime, leftAt: p.latestEndTime || null })),
      };
    }));
  } catch (error) {
    if (error instanceof InvalidRequest) throw error;
    throw new InvalidRequest('Google Meet did not say who joined. Try again in a moment.', 502);
  }
}

/** Forgets the connection, and withdraws the permission. */
async function disconnectMeet(ownerUid, all = false) {
  const connection = await MeetConnection.findOneAndDelete({ ownerUid }).lean();
  if (connection) await withdraw(ownerUid, connection, all);
}

module.exports = { MEET_SCOPE, meetUrl, connectMeet, createRoom, endCall, callsOf, disconnectMeet };
