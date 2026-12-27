const mongoose = require('mongoose');

// What was said in an interview, written down by the recorder extension on the recruiter's own computer.
const InterviewTranscriptSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true, index: true },
  interviewId: { type: String, required: true, unique: true },
  // `at` is in seconds from the start of the recording; `who` is 'you' or 'them'.
  lines: [{ _id: false, at: Number, who: { type: String, enum: ['you', 'them'] }, text: String }],
  seconds: { type: Number, default: 0 },
  fileName: { type: String, default: '' },
  recordedAt: { type: Date, required: true },
  // When each of its recordings started, so that one sent twice is not added twice.
  parts: [Date],
}, { timestamps: true });

module.exports = mongoose.model('InterviewTranscript', InterviewTranscriptSchema);
