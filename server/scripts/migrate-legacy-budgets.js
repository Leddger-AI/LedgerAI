#!/usr/bin/env node
/**
 * Converts budgets saved as dollars (before the switch to time) into hours.
 *
 *   node scripts/migrate-legacy-budgets.js --before 2026-12-13T00:00:00Z          # dry run
 *   node scripts/migrate-legacy-budgets.js --before 2026-12-13T00:00:00Z --apply  # write (once only)
 *
 * --before is when the time-based version went live in that environment.
 * Budgets last changed before it are dollars and get converted; anything
 * changed afterwards is already in hours and is left alone.
 *
 * Run from the server/ folder so .env (MONGODB_URI) is loaded.
 * Back up MongoDB first if the data matters.
 */
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const ProjectBudget = require('../models/ProjectBudget');
const Project = require('../models/Project');
const MeetingRate = require('../models/MeetingRate');
const { migrateLegacyBudgets, MIGRATION_ID } = require('../utils/legacyBudgetMigration');

(async () => {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const beforeArg = args[args.indexOf('--before') + 1];
  const before = args.includes('--before') ? new Date(beforeArg) : null;
  if (!before || Number.isNaN(before.getTime())) {
    console.error('Usage: node scripts/migrate-legacy-budgets.js --before <ISO date when the time-based version went live> [--apply]');
    process.exit(1);
  }
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set (run from server/ with a .env file).');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const result = await migrateLegacyBudgets(
      { ProjectBudget, Project, MeetingRate, connection: mongoose.connection },
      { apply, before },
    );
    if (result.alreadyApplied) {
      console.log(`Migration "${MIGRATION_ID}" was already applied. Nothing to do.`);
      return;
    }
    console.log(`Converting values last changed before ${before.toISOString()}`);
    if (result.changes.length === 0) {
      console.log('No dollar budgets found.');
    } else {
      console.table(result.changes.map((c) => ({
        type: c.kind, owner: c.ownerUid, project: c.project, dollars: c.from, rate: c.rate, hours: c.to,
      })));
    }
    console.log(apply
      ? `Applied: ${result.changes.length} value(s) converted to hours. Marked as done.`
      : 'Dry run only. Re-run with --apply to write these changes.');
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
