const mongoose = require('mongoose');

// An access code a recruiter hands to candidates. Only the recruiter's PUBLIC
// key is stored here; the private key never leaves the recruiter's browser,
// so the server cannot read what candidates submit.
const recruiterCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  ownerUid: { type: String, required: true, index: true },
  publicKeyJwk: { type: Object, required: true },
  formConfig: { type: Object, default: {} },
}, { timestamps: true });

module.exports = mongoose.model('RecruiterCode', recruiterCodeSchema);
