// Example data: an account full of things to look at, and one button that takes them out.
const express = require('express');
const verifyToken = require('../middleware/auth');
const { addApplications, addExamples, hasExamples, removeExamples } = require('../utils/exampleData');
const { logAudit } = require('../utils/audit');
const { InvalidRequest, route } = require('../utils/route');
const { isSealed } = require('./applications');

const router = express.Router();
const MOST_SEALED = 10;

router.get('/examples', verifyToken, route('This could not be looked up.', async (req, res) => {
  res.json({ there: await hasExamples(req.user.uid) });
}));

router.post('/examples', verifyToken, route('The example data could not be added. Try again.', async (req, res) => {
  const offset = Number(req.body?.offset) || 0;
  if (Math.abs(offset) > 14 * 60) throw new InvalidRequest('Unknown time zone.');
  if (!await addExamples({ ownerUid: req.user.uid, email: req.user.email, offset })) throw new InvalidRequest('Your account already has the example data.', 409);
  logAudit(req.user.uid, 'examples.added', 'account', null, null);
  res.status(201).json({ there: true });
}));

// Private applications are encrypted before they get here, so these come from the browser too.
router.post('/examples/applications', verifyToken, route('The example applications could not be added.', async (req, res) => {
  const { code, sealed } = req.body || {};
  if (typeof code !== 'string' || !Array.isArray(sealed) || !sealed.length || sealed.length > MOST_SEALED || !sealed.every(isSealed)) throw new InvalidRequest('The example applications are malformed.');
  if (!await addApplications(req.user.uid, code, sealed)) throw new InvalidRequest('There is no example data for this link.', 404);
  res.status(201).json({ there: true });
}));

router.delete('/examples', verifyToken, route('Not all of the example data could be removed. Try again.', async (req, res) => {
  const codes = await removeExamples(req.user.uid);
  if (codes) logAudit(req.user.uid, 'examples.removed', 'account', null, null);
  res.json({ there: false, codes: codes || [] });
}));

module.exports = router;
