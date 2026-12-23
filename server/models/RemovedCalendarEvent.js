const mongoose = require('mongoose');

// A calendar event whose meeting the person deleted here, so a sync skips it.
const RemovedCalendarEventSchema = new mongoose.Schema({
  ownerUid: { type: String, required: true },
  eventId: { type: String, required: true },
});
RemovedCalendarEventSchema.index({ ownerUid: 1, eventId: 1 }, { unique: true });

module.exports = mongoose.model('RemovedCalendarEvent', RemovedCalendarEventSchema);
