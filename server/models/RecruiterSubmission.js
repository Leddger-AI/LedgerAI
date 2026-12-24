const mongoose = require('mongoose');

// A candidate's application, end-to-end encrypted in the candidate's browser:
// AES-256-GCM over the answers, with the AES key wrapped by the recruiter's
// RSA-OAEP public key. The server only ever sees ciphertext.
const recruiterSubmissionSchema = new mongoose.Schema({
  code: { type: String, required: true, index: true },
  ownerUid: { type: String, required: true, index: true }, // the recruiter
  submitterUid: { type: String, required: true },
  wrappedKey: { type: String, required: true },
  iv: { type: String, required: true },
  ciphertext: { type: String, required: true },
  // The resume, encrypted with the same AES key and an iv of its own. Its name is
  // part of the answers. Leave `data` out of every query that does not need it.
  resume: { type: new mongoose.Schema({ iv: String, data: Buffer, size: Number }, { _id: false }), default: null },
}, { timestamps: true });

// One application per candidate per code; resubmitting replaces it.
recruiterSubmissionSchema.index({ code: 1, submitterUid: 1 }, { unique: true });

module.exports = mongoose.model('RecruiterSubmission', recruiterSubmissionSchema);
