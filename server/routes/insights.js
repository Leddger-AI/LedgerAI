// Numbers and files made from the person's own records.
const express = require('express');
const verifyToken = require('../middleware/auth');
const supabase = require('../supabaseClient');
const AuditLog = require('../models/AuditLog');
const Interview = require('../models/Interview');
const allRows = require('../utils/allRows');
const { csvFile } = require('../utils/csv');
const { KINDS } = require('../utils/exportData');
const { recruitingFunnel } = require('../utils/recruitingFunnel');
const { InvalidRequest, route } = require('../utils/route');
const tablePdf = require('../utils/tablePdf');

const router = express.Router();

router.get('/analysis/recruiting', verifyToken, route('Failed to compute recruiting analysis', async (req, res) => {
  const ownerUid = req.user.uid;
  const [candidates, moves, interviews] = await Promise.all([
    allRows(() => supabase.from('candidates').select('id,status,created_at,updated_at').eq('user_id', ownerUid).order('id')),
    AuditLog.find({ ownerUid, action: 'candidate.status_updated' }).sort({ createdAt: 1, _id: 1 }).select('entityId meta createdAt').lean(),
    Interview.find({ ownerUid, status: 'scheduled' }).select('scheduledAt durationMinutes').lean(),
  ]);
  const isAhead = (i) => new Date(i.scheduledAt).getTime() + (i.durationMinutes || 45) * 60_000 > Date.now();
  res.json({ ...recruitingFunnel(candidates, moves), interviewsAhead: interviews.filter(isAhead).length });
}));

const FORMATS = ['csv', 'xlsx', 'pdf', 'json'];

/** What was exported, newest first. The files themselves are not kept. */
router.get('/export/history', verifyToken, route('The history could not be loaded.', async (req, res) => {
  const list = await AuditLog.find({ ownerUid: req.user.uid, action: 'data.exported' }).sort({ createdAt: -1, _id: -1 }).limit(20).lean();
  res.json({ history: list.map(({ _id, meta, createdAt }) => ({ id: String(_id), scope: meta.scope, format: meta.format, rows: meta.rows, at: createdAt })) });
}));

/** format=xlsx answers with JSON: the browser makes the workbook from it. */
router.get('/export', verifyToken, route('The file could not be made. Try again.', async (req, res) => {
  const scope = String(req.query.scope || 'meetings').toLowerCase();
  const format = String(req.query.format || 'csv').toLowerCase();
  const kind = Object.hasOwn(KINDS, scope) && KINDS[scope];
  if (!kind) throw new InvalidRequest('Invalid export scope');
  if (!FORMATS.includes(format)) throw new InvalidRequest('Invalid export format');

  const rows = await kind.rows(req.user.uid);
  const cells = rows.map((row) => kind.columns.map((column) => row[column]));
  const day = new Date().toISOString().slice(0, 10);
  const file = {
    csv: () => ['text/csv; charset=utf-8', csvFile([kind.columns, ...cells])],
    pdf: async () => ['application/pdf', await tablePdf({ title: `LedgerAI: ${kind.label}`, note: `${rows.length} ${rows.length === 1 ? 'record' : 'records'}, ${day}`, columns: kind.columns, rows: cells })],
    json: () => ['application/json; charset=utf-8', JSON.stringify({ scope, count: rows.length, columns: kind.columns, rows }, null, 2)],
  };
  const [type, content] = await file[format === 'xlsx' ? 'json' : format]();
  await AuditLog.create({ ownerUid: req.user.uid, action: 'data.exported', entity: 'export', meta: { scope, format, rows: rows.length } });
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="ledgerai-${scope}-${day}.${format === 'xlsx' ? 'json' : format}"`);
  res.send(content);
}));

module.exports = router;
