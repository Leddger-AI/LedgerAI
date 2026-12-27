// Private applications. The recruiter's browser makes an RSA-OAEP key pair and
// sends only the public key. Candidates encrypt in their browser (AES-256-GCM, the
// AES key wrapped with that public key), so the server can keep and deliver an
// application and its resume, but never read them.
const { randomBytes } = require('node:crypto');
const express = require('express');
const mongoose = require('mongoose');
const verifyToken = require('../middleware/auth');
const RecruiterCode = require('../models/RecruiterCode');
const RecruiterSubmission = require('../models/RecruiterSubmission');
const { publicRateLimit } = require('../utils/rateLimit');
const { InvalidRequest, route } = require('../utils/route');

const router = express.Router();
const HOUR = 60 * 60 * 1000;
const createLimiter = publicRateLimit({ windowMs: HOUR, max: 60 });
// A class or an office can share one address.
const readLimiter = publicRateLimit({ windowMs: HOUR, max: 300 });
const sendLimiter = publicRateLimit({ windowMs: HOUR, max: 120 });

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^REC-[A-Z2-9]{10}$/;
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const ASKS = ['requestResume', 'requestGithub', 'requestGithubPrivate', 'requestLinkedin', 'requestPortfolio'];
const ALWAYS_ASKED_BEFORE = ['requestIdea', 'requestExperience']; // codes from before these could be switched off
const MOST_CODES = 100;
const RESUME_BYTES = 2 * 1024 * 1024;
const TAG_BYTES = 16; // what AES-GCM adds to a file

const newCode = () => 'REC-' + Array.from(randomBytes(10), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
const codeOf = (req) => String(req.params.code || '').trim().toUpperCase();
const isRsaPublicJwk = (jwk) => jwk && typeof jwk === 'object' && jwk.kty === 'RSA'
  && typeof jwk.n === 'string' && jwk.n.length >= 340 && jwk.n.length <= 1400
  && typeof jwk.e === 'string' && jwk.e.length <= 8
  && jwk.d === undefined && jwk.p === undefined && jwk.q === undefined;

function cleanFormConfig(raw) {
  const given = raw && typeof raw === 'object' ? raw : {};
  const config = {
    ...Object.fromEntries(ALWAYS_ASKED_BEFORE.map((ask) => [ask, given[ask] !== false])),
    ...Object.fromEntries(ASKS.map((ask) => [ask, Boolean(given[ask])])),
    recruiterNotes: String(given.recruiterNotes || '').slice(0, 2000),
  };
  config.requestGithubPrivate = config.requestGithub && config.requestGithubPrivate;
  return config;
}
const cleanTitle = (title) => String(title || '').trim().slice(0, 120);

const forOwner = (doc, submissions = 0) => ({
  code: doc.code, title: doc.title || '', formConfig: cleanFormConfig(doc.formConfig), closed: Boolean(doc.closed),
  keySavedAt: doc.keySavedAt || null, publicKey: doc.publicKeyJwk, createdAt: doc.createdAt, submissions,
});
async function findCode(req) {
  const code = codeOf(req);
  if (!CODE_RE.test(code)) throw new InvalidRequest('Codes look like REC- followed by 10 letters or digits.');
  const doc = await RecruiterCode.findOne({ code }).lean();
  if (!doc) throw new InvalidRequest('No recruiter has issued this code.', 404);
  return doc;
}

// The client sends its public key; the server picks the code.
router.post('/recruiter/codes', verifyToken, createLimiter, route('The link could not be created. Please try again.', async (req, res) => {
  const { publicKey, formConfig, title } = req.body || {};
  if (!isRsaPublicJwk(publicKey)) throw new InvalidRequest('A valid RSA public key (JWK) is required.');
  if (await RecruiterCode.countDocuments({ ownerUid: req.user.uid }) >= MOST_CODES) throw new InvalidRequest(`You can have ${MOST_CODES} links. Delete one you no longer need.`);
  const publicKeyJwk = { kty: 'RSA', n: publicKey.n, e: publicKey.e, alg: 'RSA-OAEP-256', ext: true };
  const create = () => RecruiterCode.create({ code: newCode(), ownerUid: req.user.uid, title: cleanTitle(title), publicKeyJwk, formConfig: cleanFormConfig(formConfig) });
  const taken = (error) => { if (error.code !== 11000) throw error; };
  const doc = await create().catch(taken) || await create().catch(taken) || await create();
  res.status(201).json({ code: forOwner(doc) });
}));

// The recruiter's own codes, with how many applications each has.
router.get('/recruiter/codes', verifyToken, route('Your links could not be loaded', async (req, res) => {
  const [codes, counts] = await Promise.all([
    RecruiterCode.find({ ownerUid: req.user.uid }).sort({ createdAt: -1 }).lean(),
    RecruiterSubmission.aggregate([{ $match: { ownerUid: req.user.uid } }, { $group: { _id: '$code', n: { $sum: 1 } } }]),
  ]);
  const byCode = new Map(counts.map(({ _id, n }) => [_id, n]));
  res.json({ codes: codes.map((c) => forOwner(c, byCode.get(c.code))) });
}));

// What it asks for, whether it takes applications, and that the key file is saved.
router.patch('/recruiter/codes/:code', verifyToken, route('The link could not be changed. Please try again.', async (req, res) => {
  const { title, formConfig, closed, keySaved } = req.body || {};
  const set = {
    ...(title !== undefined && { title: cleanTitle(title) }),
    ...(formConfig !== undefined && { formConfig: cleanFormConfig(formConfig) }),
    ...(typeof closed === 'boolean' && { closed }),
    ...(keySaved === true && { keySavedAt: new Date() }),
  };
  const doc = await RecruiterCode.findOneAndUpdate({ code: codeOf(req), ownerUid: req.user.uid }, { $set: set }, { returnDocument: 'after' }).lean();
  if (!doc) throw new InvalidRequest('This link does not exist any more.', 404);
  res.json({ code: forOwner(doc, await RecruiterSubmission.countDocuments({ code: doc.code, ownerUid: req.user.uid })) });
}));

// What a candidate needs to apply. Without signing in, so that people see what
// they are asked for before they make an account. It never says who the owner is.
router.get('/recruiter/codes/:code', readLimiter, route('The application could not be loaded', async (req, res) => {
  const doc = await findCode(req);
  const { code, title, formConfig, publicKey, closed } = forOwner(doc);
  res.json(closed ? { code, title, closed } : { code, title, closed, formConfig, publicKey });
}));

// Its applications can only be read with its key, so they go with it.
router.delete('/recruiter/codes/:code', verifyToken, route('The link could not be deleted. Please try again.', async (req, res) => {
  const code = codeOf(req);
  const doc = await RecruiterCode.findOneAndDelete({ code, ownerUid: req.user.uid });
  if (!doc) throw new InvalidRequest('This link does not exist any more.', 404);
  const removed = await RecruiterSubmission.deleteMany({ code, ownerUid: req.user.uid });
  res.json({ deleted: true, submissionsDeleted: removed.deletedCount });
}));

const isB64 = (text, min, max) => typeof text === 'string' && text.length >= min && text.length <= max && text.length % 4 === 0 && B64_RE.test(text);

const isSealed = (given) => isB64(given?.wrappedKey, 300, 1400) && isB64(given.iv, 16, 16) && isB64(given.ciphertext, 24, 90000);

/** The encrypted resume as it is stored, or null when none came. */
function resumeOf(given) {
  if (given === undefined || given === null) return null;
  const longest = Math.ceil((RESUME_BYTES + TAG_BYTES) / 3) * 4;
  if (!isB64(given.iv, 16, 16) || !isB64(given.ciphertext, 24, longest)) throw new InvalidRequest('The encrypted resume is malformed or larger than 2 MB.');
  const data = Buffer.from(given.ciphertext, 'base64');
  return { iv: given.iv, data, size: data.length - TAG_BYTES };
}

// Sending again replaces the earlier application, resume included.
router.post('/recruiter/codes/:code/submissions', verifyToken, sendLimiter, route('The application could not be delivered. Please try again.', async (req, res) => {
  const { wrappedKey, iv, ciphertext, resume: given } = req.body || {};
  if (!isSealed({ wrappedKey, iv, ciphertext })) {
    throw new InvalidRequest('The encrypted application is malformed or too large.');
  }
  const resume = resumeOf(given);
  const doc = await findCode(req);
  if (doc.closed) throw new InvalidRequest('This application was closed and takes no more answers.', 409);
  const { requestResume } = cleanFormConfig(doc.formConfig);
  if (requestResume !== Boolean(resume)) {
    throw new InvalidRequest(requestResume ? 'A resume is asked for now. Reload the page to add it.' : 'A resume is no longer asked for. Reload the page and send again.', 409);
  }
  const sub = await RecruiterSubmission.findOneAndUpdate(
    { code: doc.code, submitterUid: req.user.uid },
    { $set: { ownerUid: doc.ownerUid, wrappedKey, iv, ciphertext, resume } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, projection: { updatedAt: 1 } },
  );
  res.status(201).json({ delivered: true, submittedAt: sub.updatedAt });
}));

// The candidate's own side: when they applied, and taking it back.
router.get('/recruiter/codes/:code/submissions/mine', verifyToken, route('Your application could not be looked up', async (req, res) => {
  const sub = await RecruiterSubmission.findOne({ code: codeOf(req), submitterUid: req.user.uid }).select('updatedAt').lean();
  res.json({ submittedAt: sub?.updatedAt || null });
}));
router.delete('/recruiter/codes/:code/submissions/mine', verifyToken, route('Your application could not be taken back. Please try again.', async (req, res) => {
  const { deletedCount } = await RecruiterSubmission.deleteOne({ code: codeOf(req), submitterUid: req.user.uid });
  if (!deletedCount) throw new InvalidRequest('There is no application of yours here any more.', 404);
  res.json({ deleted: true });
}));

// Applications delivered to this recruiter, still encrypted. A resume only says how large it is.
router.get('/recruiter/submissions', verifyToken, route('The applications could not be loaded', async (req, res) => {
  const subs = await RecruiterSubmission.find({ ownerUid: req.user.uid }).select('-resume.data').sort({ updatedAt: -1 }).limit(500).lean();
  res.json({
    submissions: subs.map((s) => ({
      id: String(s._id), code: s.code, wrappedKey: s.wrappedKey, iv: s.iv, ciphertext: s.ciphertext,
      resume: s.resume ? { size: s.resume.size } : null, submittedAt: s.updatedAt,
    })),
  });
}));

const ownSubmission = (req) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new InvalidRequest('This application does not exist any more.', 404);
  return { _id: req.params.id, ownerUid: req.user.uid };
};
router.get('/recruiter/submissions/:id/resume', verifyToken, route('The resume could not be loaded. Please try again.', async (req, res) => {
  const sub = await RecruiterSubmission.findOne(ownSubmission(req)).select('resume wrappedKey');
  if (!sub?.resume) throw new InvalidRequest('This application has no resume.', 404);
  // The key comes along: the candidate may have sent again since the list was loaded.
  res.json({ wrappedKey: sub.wrappedKey, iv: sub.resume.iv, ciphertext: sub.resume.data.toString('base64') });
}));

router.delete('/recruiter/submissions/:id', verifyToken, route('The application could not be deleted. Please try again.', async (req, res) => {
  const { deletedCount } = await RecruiterSubmission.deleteOne(ownSubmission(req));
  if (!deletedCount) throw new InvalidRequest('This application does not exist any more.', 404);
  res.json({ deleted: true });
}));

module.exports = router;
module.exports.isSealed = isSealed;
