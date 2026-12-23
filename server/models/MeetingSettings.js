const mongoose = require('mongoose');

// One person's choices for cost and tagging. Their default hourly rate is the
// MeetingRate row for default/default/default.
const MeetingSettingsSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true, unique: true },
  // Automatic tags below this confidence (0-100) go to the review queue.
  confidenceThreshold: { type: Number, default: 70, min: 0, max: 100 },
  // A single meeting costing this much or more creates an alert. 0 turns it off.
  expensiveMeetingCost: { type: Number, default: 500, min: 0 },
  // Decides which month a meeting belongs to, for example 'Asia/Kolkata'.
  timeZone: { type: String, default: null },
  // Meeting titles are sent to Gemini only while this is on.
  aiTagging: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('MeetingSettings', MeetingSettingsSchema);
