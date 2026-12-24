// Adding candidates who did not come through a form: from a file, or one from a private application.
const { randomUUID } = require('node:crypto');
const express = require('express');
const verifyToken = require('../middleware/auth');
const supabase = require('../supabaseClient');
const CandidateNote = require('../models/CandidateNote');
const allRows = require('../utils/allRows');
const { logAudit } = require('../utils/audit');
const { STATUSES } = require('../utils/recruitingFunnel');
const { InvalidRequest, route } = require('../utils/route');

const router = express.Router();
const MOST = 500;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value, longest) => (typeof value === 'string' ? value.trim().slice(0, longest) : '');

/** { candidates: [{ name, email, status, note }] }. Somebody whose address is already known is left as they are. */
router.post('/candidates/import', verifyToken, route('The candidates could not be added. Please try again.', async (req, res) => {
  const given = req.body?.candidates;
  if (!Array.isArray(given) || !given.length || given.length > MOST) throw new InvalidRequest(`Add 1 to ${MOST} candidates at a time.`);
  const ownerUid = req.user.uid;
  const stored = await allRows(() => supabase.from('candidates').select('id,email').eq('user_id', ownerUid).order('id'));
  const idOf = new Map(stored.filter((c) => c.email).map((c) => [c.email.trim().toLowerCase(), c.id]));

  const at = new Date().toISOString();
  const rows = [];
  const notes = [];
  const candidates = given.map((one) => {
    const name = text(one?.name, 200);
    const email = text(one?.email, 254).toLowerCase();
    if (!name && !email) throw new InvalidRequest('Every candidate needs a name or an email address.');
    if (email && !EMAIL.test(email)) throw new InvalidRequest(`“${email}” is not an email address.`);
    if (one.status && !STATUSES.includes(one.status)) throw new InvalidRequest(`“${text(String(one.status), 40)}” is not a status.`);
    if (email && idOf.has(email)) return { id: idOf.get(email), added: false };
    const id = randomUUID();
    if (email) idOf.set(email, id);
    rows.push({ id, user_id: ownerUid, name: name || null, email: email || null, normalized_email: email || null, status: one.status || (email ? 'new' : 'needs_contact_review'), created_at: at, updated_at: at });
    const note = text(one.note, 5000);
    if (note) notes.push({ ownerUid, candidateId: id, text: note });
    return { id, added: true };
  });
  if (rows.length) {
    const { error } = await supabase.from('candidates').insert(rows);
    if (error) throw error;
    await CandidateNote.insertMany(notes);
    logAudit(ownerUid, 'candidate.imported', 'candidate', null, { count: rows.length });
  }
  res.status(201).json({ added: rows.length, known: given.length - rows.length, candidates });
}));

module.exports = router;
