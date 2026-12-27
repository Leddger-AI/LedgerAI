const mongoose = require('mongoose');

// One person's permission to make Google Meet rooms in their own account. Tokens are encrypted.
const MeetConnectionSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true, unique: true },
  googleEmail: { type: String, default: null },
  accessToken: { type: mongoose.Schema.Types.Mixed, default: null },
  refreshToken: { type: mongoose.Schema.Types.Mixed, required: true },
  tokenExpiry: { type: Date, default: null },
  connectedAt: { type: Date, default: Date.now },
  // Google no longer accepts the saved permission: the person must reconnect.
  needsReconnect: { type: Boolean, default: false },
});

module.exports = mongoose.model('MeetConnection', MeetConnectionSchema);
