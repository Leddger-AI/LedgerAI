const mongoose = require('mongoose');

// A link a recruiter hands to candidates. Only the recruiter's PUBLIC key is
// stored here; the private key never leaves the recruiter's browser, so the
// server cannot read what candidates submit.
const recruiterCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  ownerUid: { type: String, required: true, index: true },
  title: { type: String, trim: true, maxlength: 120, default: '' }, // what people apply for
  publicKeyJwk: { type: Object, required: true },
  formConfig: { type: Object, default: {} },
  closed: { type: Boolean, default: false },
  keySavedAt: { type: Date, default: null }, // when the recruiter said they saved the key file
}, { timestamps: true });

module.exports = mongoose.model('RecruiterCode', recruiterCodeSchema);
