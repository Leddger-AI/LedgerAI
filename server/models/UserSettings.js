const mongoose = require('mongoose');

// What a person chose in Settings and the server needs to know.
const UserSettingsSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true, unique: true },
  // A project suggestion less sure than this (in %) waits for the person's answer.
  reviewBelow: { type: Number, min: 30, max: 90, default: 70 },
});

module.exports = mongoose.model('UserSettings', UserSettingsSchema);
