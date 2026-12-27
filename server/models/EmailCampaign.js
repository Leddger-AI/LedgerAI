const mongoose = require('mongoose');

const EmailCampaignSchema = new mongoose.Schema({
  ownerUid: {
    type: String,
    required: true,
    index: true,
  },
  name: {
    type: String,
    default: '',
  },
  draftId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'EmailDraft',
    required: true,
  },
  accountId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'EmailAccount',
    default: null,
  },
  status: {
    type: String,
    enum: ['draft', 'queued', 'scheduled', 'sending', 'sent', 'partial', 'paused', 'failed', 'needs_review', 'cancelled'],
    default: 'draft',
  },
  recipients: {
    type: [{
      email: String,
      name: String,
      variables: mongoose.Schema.Types.Mixed,
      status: {
        type: String,
        enum: ['pending', 'sending', 'sent', 'failed', 'unknown', 'suppressed', 'opened'],
        default: 'pending',
      },
      error: { type: String, default: null },
      sentAt: { type: Date, default: null },
    }],
    default: [],
  },
  sentCount: {
    type: Number,
    default: 0,
  },
  failedCount: {
    type: Number,
    default: 0,
  },
  openCount: {
    type: Number,
    default: 0,
  },
  replyCount: {
    type: Number,
    default: 0,
  },
  scheduledAt: {
    type: Date,
    default: null,
  },
  sentAt: {
    type: Date,
    default: null,
  },
  startedAt: { type: Date, default: null },
  requestId: { type: String, default: undefined },
  parentCampaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailCampaign', default: null },
  snapshot: {
    subject: { type: String, default: '' },
    bodyHtml: { type: String, default: '' },
    senderEmail: { type: String, default: '' },
  },
  suppressedCount: { type: Number, default: 0 },
  lastError: { type: String, default: null },
  loggedAt: { type: Date, default: null },
  example: { type: Boolean, default: undefined }, // to look at only: it is never sent
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Hot paths filter by owner (+status/+recency) — compound indexes cover them
EmailCampaignSchema.index({ ownerUid: 1, createdAt: -1 });
EmailCampaignSchema.index({ ownerUid: 1, status: 1 });
EmailCampaignSchema.index({ ownerUid: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } });

module.exports = mongoose.model('EmailCampaign', EmailCampaignSchema);
