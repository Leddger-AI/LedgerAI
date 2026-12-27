const mongoose = require('mongoose');

/** Which records of an account are examples, so that exactly those can be removed again. */
const exampleDataSchema = new mongoose.Schema({
  _id: String, // the owner again: one per account, also when two requests come at once
  ownerUid: { type: String, required: true },
  tables: { type: mongoose.Schema.Types.Mixed, default: {} }, // Supabase table -> ids
  collections: { type: mongoose.Schema.Types.Mixed, default: {} }, // model -> ids
  projects: { type: [String], default: [] },
  departments: { type: [String], default: [] },
}, { timestamps: true });

module.exports = mongoose.model('ExampleData', exampleDataSchema);
