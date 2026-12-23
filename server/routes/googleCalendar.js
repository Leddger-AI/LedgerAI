// Connecting Google Calendar and syncing it.
const express = require('express');
const verifyToken = require('../middleware/auth');
const CalendarConnection = require('../models/CalendarConnection');
const { logAudit } = require('../utils/audit');
const { keepCopiedMeetings, syncCalendar } = require('../utils/calendarSync');
const { safeFrontendUrl } = require('../utils/frontendUrl');
const googleCalendar = require('../utils/googleCalendar');

const router = express.Router();

/** A problem the person can fix, with the message to show. */
class InvalidRequest extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const route = (failure, handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (error instanceof InvalidRequest) return res.status(error.status).json({ error: error.message });
    console.error(`${failure}:`, error);
    return res.status(500).json({ error: failure });
  }
};

router.get('/google-calendar/status', verifyToken, route('Failed to check the calendar', async (req, res) => {
  const connection = await CalendarConnection.findOne({ ownerUid: req.user.uid }).lean();
  res.json({
    available: googleCalendar.isConfigured(),
    connected: Boolean(connection),
    ...(connection && {
      email: connection.googleEmail,
      lastSyncAt: connection.lastSyncAt,
      lastError: connection.lastError,
      needsReconnect: connection.needsReconnect,
    }),
  });
}));

router.get('/google-calendar/auth', verifyToken, route('Failed to open Google', async (req, res) => {
  if (!googleCalendar.isConfigured()) throw new InvalidRequest('Google Calendar is not set up on this server yet', 503);
  res.json({ authUrl: googleCalendar.permissionUrl(req.user.uid) });
}));

// Google sends the browser here, without a sign-in. Nothing is saved yet: the
// answer goes to the website, which returns it below as the signed-in person.
// That way a link made by someone else cannot attach your calendar to their
// account. After "#" it stays out of server logs.
router.get('/google-calendar/callback', (req, res) => {
  const { code, state } = req.query;
  const answer = typeof code === 'string' && typeof state === 'string'
    ? { calendar_grant: code, calendar_state: state }
    : { calendar_grant: '' };
  res.redirect(`${safeFrontendUrl()}/dashboard/settings/integrations#${new URLSearchParams(answer)}`);
});

router.post('/google-calendar/connect', verifyToken, route('Google Calendar could not be connected. Please try again.', async (req, res) => {
  const ownerUid = req.user.uid;
  const { code, state } = req.body || {};
  if (typeof code !== 'string' || !code || !googleCalendar.isStateFor(state, ownerUid)) throw new InvalidRequest('This connection request has expired. Please try again.');
  const { granted, replaced } = await googleCalendar.connect(ownerUid, code);
  if (!granted) throw new InvalidRequest('Tick the calendar box on Google\'s page so meetings can be read, then try again.');
  if (replaced) await keepCopiedMeetings(ownerUid);
  logAudit(ownerUid, 'calendar.connected', 'google_calendar', null, null);
  res.json({ connected: true });
}));

router.post('/google-calendar/sync', verifyToken, route('Failed to sync the calendar', async (req, res) => {
  const { ok, reason, message, ...counts } = await syncCalendar(req.user.uid);
  if (ok) return res.json(counts);
  if (reason === 'not_connected') throw new InvalidRequest('Connect Google Calendar first', 409);
  if (reason === 'busy') throw new InvalidRequest('A sync is already running. Try again in a minute.', 409);
  throw new InvalidRequest(message, reason === 'reconnect' ? 409 : 502);
}));

router.delete('/google-calendar', verifyToken, route('Failed to disconnect the calendar', async (req, res) => {
  await googleCalendar.disconnect(req.user.uid);
  await keepCopiedMeetings(req.user.uid);
  logAudit(req.user.uid, 'calendar.disconnected', 'google_calendar', null, null);
  res.json({ connected: false });
}));

module.exports = router;
