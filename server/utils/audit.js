// Must never throw or break requests: failures are only written to the console.
// Wait for it where a page is calculated from the log; elsewhere it can finish later.

async function logAudit(ownerUid, action, entity, entityId, meta) {
  try {
    if (!ownerUid || !action) return;
    const AuditLog = require('../models/AuditLog');
    await AuditLog.create({
      ownerUid,
      action,
      entity: entity || null,
      entityId: entityId ? String(entityId) : null,
      meta: meta || null,
    });
  } catch (err) {
    console.warn('[Audit] write failed:', err.message);
  }
}

module.exports = { logAudit };
