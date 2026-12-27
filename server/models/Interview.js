const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true, index: true },
  candidateId: { type: String, default: null },
  candidateName: { type: String, required: true, trim: true },
  candidateEmail: { type: String, default: '', trim: true },
  role: { type: String, default: 'Candidate Interview', trim: true },
  interviewer: { type: String, default: 'Hiring Manager', trim: true },
  scheduledAt: { type: Date, required: true },
  durationMinutes: { type: Number, default: 45, min: 15 },
  meetingUrl: { type: String, required: true },
  // 'jitsi' stands for rooms from before Google Meet; none are made any more.
  provider: { type: String, enum: ['jitsi', 'google_meet', 'custom'], default: 'custom' },
  // Google's name of the room, if LedgerAI made it: then the call can be ended from here.
  meetSpace: { type: String, default: null },
  // The person was told, in the invitation, that the interview may be recorded.
  mayRecord: { type: Boolean, default: false },
  status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
  rating: { type: Number, min: 1, max: 5, default: null },
  notes: { type: String, default: '' },
  inviteSent: { type: Boolean, default: false },
  // When its transcript was saved. The words are an InterviewTranscript.
  transcriptAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('Interview', interviewSchema);
