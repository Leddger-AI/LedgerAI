// Shared by the cost routes: checking what was sent and answering failures.
const { validate: isUuid } = require('uuid');

/** A problem with the request that the person can fix. */
class InvalidRequest extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

// The database has not had meeting_cost_migration.sql run on it.
const isOldDatabase = error => ['42703', '42P01', 'PGRST204', 'PGRST205'].includes(error?.code);

/** Wraps a route so every failure becomes a clear JSON answer. */
const route = (failure, handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (error instanceof InvalidRequest) return res.status(error.status).json({ error: error.message });
    console.error(`${failure}:`, error);
    if (isOldDatabase(error)) {
      return res.status(503).json({ error: 'The database needs an update before this works. An administrator must run server/meeting_cost_migration.sql.' });
    }
    return res.status(500).json({ error: failure });
  }
};

function text(value, label, { max = 200, required = false } = {}) {
  if (value !== undefined && value !== null && typeof value !== 'string') throw new InvalidRequest(`${label} must be text`);
  const trimmed = (value || '').trim();
  if (required && !trimmed) throw new InvalidRequest(`${label} is required`);
  if (trimmed.length > max) throw new InvalidRequest(`${label} can have at most ${max} characters`);
  return trimmed || null;
}

function number(value, label, { min = 0, max = 1_000_000 } = {}) {
  const parsed = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  if (value === null || typeof value === 'boolean' || !Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new InvalidRequest(`${label} must be a number from ${min} to ${max}`);
  }
  return parsed;
}

function rowId(value, label) {
  if (!isUuid(value)) throw new InvalidRequest(`${label} not found`, 404);
  return value;
}

/** The first row of an update or delete, or "not found". */
function onlyRow({ data, error }, label) {
  if (error) throw error;
  if (!data?.length) throw new InvalidRequest(`${label} not found`, 404);
  return data[0];
}

module.exports = { InvalidRequest, route, text, number, rowId, onlyRow };
