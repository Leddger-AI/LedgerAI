const mongoose = require('mongoose');

const EmailDraftSchema = new mongoose.Schema({
  ownerUid: {
    type: String,
    required: true,
    index: true,
  },
  subject: {
    type: String,
    default: '',
  },
  bodyHtml: {
    type: String,
    default: '',
  },
  variables: {
    type: [{
      id: String,
      label: String,
    }],
    default: [],
  },
  dataSourceType: {
    type: String,
    enum: ['upload', 'roster_studio', 'none'],
    default: 'none',
  },
  dataSourceFile: {
    type: String,
    default: null,
  },
  dataSourceSheetId: {
    type: String,
    default: null,
  },
  // The sender chosen in the composer, and which column fills which variable.
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailAccount', default: null },
  mapping: { type: mongoose.Schema.Types.Mixed, default: undefined },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Hot path sorts by owner+recency — compound index covers it
EmailDraftSchema.index({ ownerUid: 1, updatedAt: -1 });

module.exports = mongoose.model('EmailDraft', EmailDraftSchema);
