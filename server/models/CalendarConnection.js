const mongoose = require('mongoose');

// One person's read-only Google Calendar connection. Tokens are encrypted.
const CalendarConnectionSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true, unique: true },
  googleEmail: { type: String, default: null },
  accessToken: { type: mongoose.Schema.Types.Mixed, default: null },
  refreshToken: { type: mongoose.Schema.Types.Mixed, required: true },
  tokenExpiry: { type: Date, default: null },
  connectedAt: { type: Date, default: Date.now },
  // Google's bookmark: the next sync returns only what changed after it.
  syncToken: { type: String, default: null },
  lastFullSyncAt: { type: Date, default: null },
  lastSyncAt: { type: Date, default: null },
  lastError: { type: String, default: null },
  failures: { type: Number, default: 0 },
  // Google no longer accepts the saved permission: the person must reconnect.
  needsReconnect: { type: Boolean, default: false },
  // Set while a sync runs, so two never run at once.
  syncStartedAt: { type: Date, default: null },
});

module.exports = mongoose.model('CalendarConnection', CalendarConnectionSchema);
