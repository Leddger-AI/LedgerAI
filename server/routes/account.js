// What a person chooses in Settings, and the checks the settings pages offer.
const express = require('express');
const verifyToken = require('../middleware/auth');
const UserSettings = require('../models/UserSettings');
const { logAudit } = require('../utils/audit');
const { checkGeminiKey } = require('../utils/geminiClient');
const { isConfigured, isStateFor } = require('../utils/googleCalendar');
const { connectSender, senderUrl } = require('../utils/googleSender');
const { InvalidRequest, route } = require('../utils/route');
const { getSettings } = require('../utils/userSettings');

const router = express.Router();

router.get('/user/settings', verifyToken, route('Your settings could not be loaded', async (req, res) => {
  res.json({ ...await getSettings(req.user.uid), serverHasAiKey: Boolean((process.env.GEMINI_API_KEY || '').trim()) });
}));

router.put('/user/settings', verifyToken, route('Your settings could not be saved', async (req, res) => {
  const { reviewBelow } = req.body || {};
  if (!Number.isInteger(reviewBelow) || reviewBelow < 30 || reviewBelow > 90) throw new InvalidRequest('Choose a number from 30 to 90.');
  await UserSettings.updateOne({ ownerUid: req.user.uid }, { $set: { reviewBelow } }, { upsert: true });
  res.json(await getSettings(req.user.uid));
}));

// Asks Google one short question with the key. The key is not saved or logged.
router.post('/ai/test-key', verifyToken, route('The key could not be tested', async (req, res) => {
  const key = String(req.headers['x-gemini-api-key'] || '').trim();
  if (!key) throw new InvalidRequest('Paste a key first.');
  res.json(await checkGeminiKey(key));
}));

router.get('/email/google/auth', verifyToken, route('Failed to open Google', async (req, res) => {
  if (!isConfigured()) throw new InvalidRequest('Signing in with Google is not set up on this server yet', 503);
  res.json({ authUrl: senderUrl(req.user.uid) });
}));

router.post('/email/google/connect', verifyToken, route('The address could not be connected. Please try again.', async (req, res) => {
  const { code, state } = req.body || {};
  if (typeof code !== 'string' || !code || !isStateFor(state, req.user.uid, 'sender')) throw new InvalidRequest('This connection request has expired. Please try again.');
  const account = await connectSender(req.user.uid, code);
  if (!account) throw new InvalidRequest('Tick the box to send email on Google\'s page, then try again.');
  logAudit(req.user.uid, 'sender.connected', 'email_account', account._id, null);
  res.json({ id: account._id, email: account.email });
}));

module.exports = router;
