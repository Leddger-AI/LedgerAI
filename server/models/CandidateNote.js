const mongoose = require('mongoose');

// What the recruiter wrote about a candidate. Only the recruiter can read it.
const candidateNoteSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true, index: true },
  candidateId: { type: String, required: true },
  text: { type: String, required: true, trim: true, maxlength: 5000 },
}, { timestamps: true });

candidateNoteSchema.index({ ownerUid: 1, candidateId: 1, createdAt: -1 });

module.exports = mongoose.model('CandidateNote', candidateNoteSchema);
