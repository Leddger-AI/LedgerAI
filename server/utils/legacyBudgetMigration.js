/**
 * One-off migration: budgets saved before LedgerAI switched from money to
 * time were dollar amounts. They are now read as hours, so a $100 budget
 * showed up as "100 h". The old cost formula was
 *   cost = person-hours × hourly rate
 * so the exact equivalent is
 *   hours = dollars ÷ hourly rate
 * using the owner's default rate (or the old $75 default if none was set).
 *
 * Only values last changed before `before` (the moment the time-based
 * version went live) are converted — budgets set afterwards are already
 * hours. Guarded by a marker document so it can never run twice.
 */
const MIGRATION_ID = 'budgets-dollars-to-hours-2026-12';
const LEGACY_DEFAULT_RATE = 75;

const toHours = (dollars, rate) => Math.round((Number(dollars) / rate) * 10) / 10;

/**
 * @param {object} models { ProjectBudget, Project, MeetingRate, connection }
 * @param {{ apply?: boolean, before: Date }} options apply=false is a dry run;
 *   `before` is required: only records last updated before it are converted
 * @returns {Promise<{ alreadyApplied: boolean, changes: Array, applied: boolean }>}
 */
async function migrateLegacyBudgets({ ProjectBudget, Project, MeetingRate, connection }, { apply = false, before } = {}) {
  if (!(before instanceof Date) || Number.isNaN(before.getTime())) {
    throw new Error('A valid `before` date is required (when the time-based version went live).');
  }
  const markers = connection.collection('migrations');
  if (await markers.findOne({ _id: MIGRATION_ID })) {
    return { alreadyApplied: true, applied: false, changes: [] };
  }

  const rateCache = new Map();
  const rateFor = async (ownerUid) => {
    if (!rateCache.has(ownerUid)) {
      const r = await MeetingRate.findOne({ ownerUid, dept: 'default', level: 'default', region: 'default' }).lean();
      rateCache.set(ownerUid, r && r.hourlyRate > 0 ? r.hourlyRate : LEGACY_DEFAULT_RATE);
    }
    return rateCache.get(ownerUid);
  };

  const changes = [];
  for (const b of await ProjectBudget.find({ monthlyCap: { $gt: 0 }, updatedAt: { $lt: before } }).lean()) {
    const rate = await rateFor(b.ownerUid);
    changes.push({ kind: 'budget', id: b._id, ownerUid: b.ownerUid, project: b.project, from: b.monthlyCap, to: toHours(b.monthlyCap, rate), rate });
  }
  for (const p of await Project.find({ budget: { $gt: 0 }, updatedAt: { $lt: before } }).lean()) {
    const rate = await rateFor(p.ownerUid);
    changes.push({ kind: 'project', id: p._id, ownerUid: p.ownerUid, project: p.name, from: p.budget, to: toHours(p.budget, rate), rate });
  }

  if (apply) {
    for (const c of changes) {
      if (c.kind === 'budget') await ProjectBudget.updateOne({ _id: c.id }, { $set: { monthlyCap: c.to, updatedAt: new Date() } });
      else await Project.updateOne({ _id: c.id }, { $set: { budget: c.to } });
    }
    await markers.insertOne({ _id: MIGRATION_ID, appliedAt: new Date(), before, changed: changes.length });
  }

  return { alreadyApplied: false, applied: apply, changes };
}

module.exports = { migrateLegacyBudgets, MIGRATION_ID, LEGACY_DEFAULT_RATE };
