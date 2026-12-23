// Projects, their monthly caps, and alerts.
const express = require('express');
const verifyToken = require('../middleware/auth');
const supabase = require('../supabaseClient');
const MeetingSplit = require('../models/MeetingSplit');
const ProjectBudget = require('../models/ProjectBudget');
const { logAudit } = require('../utils/audit');
const { checkCostsQuietly, monthSpend } = require('../utils/costAlerts');
const { InvalidRequest, route, text, number, rowId, onlyRow } = require('../utils/costRequest');
const { isTimeZone, loadSettings } = require('../utils/meetingCost');
const { retagQueue } = require('../utils/meetingTagging');

const router = express.Router();

function readProject(body = {}) {
  const keywords = body.keywords ?? [];
  if (!Array.isArray(keywords) || keywords.length > 50) throw new InvalidRequest('Use at most 50 keywords');
  return {
    name: text(body.name, 'Name', { required: true, max: 120 }),
    code: text(body.code, 'Code', { max: 40 }),
    lead: text(body.lead, 'Lead'),
    description: text(body.description, 'Description', { max: 1000 }),
    keywords: [...new Set(keywords.map(word => text(word, 'Keyword', { max: 60 })).filter(Boolean))],
  };
}

function projectSaved(result) {
  if (result.error?.code === '23505') throw new InvalidRequest('You already have a project with this name', 409);
  return onlyRow(result, 'Project');
}

const saveCap = (ownerUid, project, monthlyCap) => ProjectBudget.findOneAndUpdate(
  { ownerUid, project }, { monthlyCap, updatedAt: new Date() }, { upsert: true, new: true },
);

// New names or keywords may settle meetings that were waiting for a decision.
// Only the person's own rules run here, so saving stays quick.
async function retag(ownerUid) {
  const tagged = await retagQueue(ownerUid, { settings: await loadSettings(ownerUid), useAi: false });
  await checkCostsQuietly(ownerUid);
  return tagged;
}

router.get('/projects', verifyToken, route('Failed to fetch projects', async (req, res) => {
  const { data, error } = await supabase.from('projects').select('*').eq('user_id', req.user.uid).order('name');
  if (error) throw error;
  res.json({ projects: data });
}));

router.post('/projects', verifyToken, route('Failed to save project', async (req, res) => {
  const ownerUid = req.user.uid;
  const project = projectSaved(await supabase.from('projects').insert({ ...readProject(req.body), status: 'active', user_id: ownerUid }).select('*'));
  logAudit(ownerUid, 'project.created', 'project', project.id, { name: project.name });
  res.status(201).json({ project, tagged: await retag(ownerUid) });
}));

router.put('/projects/:id', verifyToken, route('Failed to save project', async (req, res) => {
  const ownerUid = req.user.uid;
  const id = rowId(req.params.id, 'Project');
  const { status } = req.body || {};
  if (status !== undefined && !['active', 'archived'].includes(status)) throw new InvalidRequest('Unknown status');
  const before = onlyRow(await supabase.from('projects').select('*').eq('id', id).eq('user_id', ownerUid), 'Project');
  const project = projectSaved(await supabase.from('projects')
    .update({ ...readProject({ ...before, ...req.body }), ...(status && { status }), updated_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', ownerUid).select('*'));
  if (project.name !== before.name) { // meetings, splits and caps refer to a project by name
    const { error } = await supabase.from('meetings').update({ ai_project: project.name }).eq('user_id', ownerUid).eq('ai_project', before.name);
    if (error) throw error;
    await MeetingSplit.updateMany({ ownerUid, 'parts.aiProject': before.name }, { $set: { 'parts.$[part].aiProject': project.name } }, { arrayFilters: [{ 'part.aiProject': before.name }] });
    if (await ProjectBudget.exists({ ownerUid, project: before.name })) {
      await ProjectBudget.deleteOne({ ownerUid, project: project.name });
      await ProjectBudget.updateOne({ ownerUid, project: before.name }, { project: project.name });
    }
  }
  logAudit(ownerUid, 'project.updated', 'project', id, { from: before.name, to: project.name, status: project.status });
  res.json({ project, tagged: await retag(ownerUid) });
}));

router.delete('/projects/:id', verifyToken, route('Failed to delete project', async (req, res) => {
  const ownerUid = req.user.uid;
  const id = rowId(req.params.id, 'Project');
  const { name } = onlyRow(await supabase.from('projects').select('name').eq('id', id).eq('user_id', ownerUid), 'Project');
  const { data: used, error } = await supabase.from('meetings').select('id').eq('user_id', ownerUid).eq('ai_project', name).limit(1);
  if (error) throw error;
  if (used.length || await MeetingSplit.exists({ ownerUid, 'parts.aiProject': name })) {
    throw new InvalidRequest('This project has meetings. Archive it instead, so their cost stays in your history.', 409);
  }
  onlyRow(await supabase.from('projects').delete().eq('id', id).eq('user_id', ownerUid).select('id'), 'Project');
  await ProjectBudget.deleteOne({ ownerUid, project: name });
  logAudit(ownerUid, 'project.deleted', 'project', id, { name });
  await checkCostsQuietly(ownerUid);
  res.json({ message: 'Project deleted' });
}));

// --- Monthly caps ---

router.get('/budgets', verifyToken, route('Failed to fetch budgets', async (req, res) => {
  res.json({ budgets: await ProjectBudget.find({ ownerUid: req.user.uid }).sort({ project: 1 }).lean() });
}));

router.post('/budgets', verifyToken, route('Failed to save budget', async (req, res) => {
  const project = text(req.body?.project, 'Project', { required: true });
  const budget = await saveCap(req.user.uid, project, number(req.body.monthlyCap, 'Monthly cap', { max: 1_000_000_000 }));
  logAudit(req.user.uid, 'budget.upserted', 'project_budget', budget._id, { project, monthlyCap: budget.monthlyCap });
  await checkCostsQuietly(req.user.uid);
  res.status(201).json({ budget });
}));

router.delete('/budgets/:id', verifyToken, route('Failed to delete budget', async (req, res) => {
  if (!/^[0-9a-f]{24}$/i.test(req.params.id)) throw new InvalidRequest('Budget not found', 404);
  const budget = await ProjectBudget.findOneAndDelete({ _id: req.params.id, ownerUid: req.user.uid });
  if (!budget) throw new InvalidRequest('Budget not found', 404);
  logAudit(req.user.uid, 'budget.deleted', 'project_budget', req.params.id, null);
  await checkCostsQuietly(req.user.uid);
  res.json({ message: 'Budget deleted' });
}));

/** This month for each project: spent so far, still planned, and the cap. */
router.get('/budgets/overview', verifyToken, route('Failed to build budget overview', async (req, res) => {
  const ownerUid = req.user.uid;
  const timeZone = isTimeZone(req.query.timeZone) ? req.query.timeZone : (await loadSettings(ownerUid)).timeZone;
  const [{ month, projects }, budgets] = await Promise.all([
    monthSpend(ownerUid, timeZone), ProjectBudget.find({ ownerUid }).sort({ project: 1 }).lean(),
  ]);
  const row = (project, budget) => {
    const { spent, planned } = projects.get(project) || { spent: 0, planned: 0 };
    const monthlyCap = budget?.monthlyCap || 0;
    return { project, budgetId: budget?._id || null, monthlyCap, spent, planned, pct: monthlyCap > 0 ? Math.round((spent / monthlyCap) * 100) : 0 };
  };
  const capped = new Set(budgets.map(budget => budget.project));
  res.json({
    month: month.key,
    rows: [
      ...budgets.map(budget => row(budget.project, budget)),
      ...[...projects.keys()].filter(project => !capped.has(project)).map(project => row(project)),
    ],
  });
}));

// --- Alerts ---

router.get('/alerts', verifyToken, route('Failed to fetch alerts', async (req, res) => {
  const { data, error } = await supabase.from('alerts').select('*').eq('user_id', req.user.uid).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  res.json({ alerts: data });
}));

router.post('/alerts', verifyToken, route('Failed to save alert', async (req, res) => {
  const { data, error } = await supabase.from('alerts').insert({
    user_id: req.user.uid,
    type: text(req.body?.type, 'Type', { max: 20 }) || 'info',
    title: text(req.body?.title, 'Title', { required: true }),
    description: text(req.body?.description, 'Description', { max: 2000 }),
    resolved: false,
  }).select('*').single();
  if (error) throw error;
  res.json({ alert: data });
}));

router.put('/alerts/:id/resolve', verifyToken, route('Failed to resolve alert', async (req, res) => {
  const id = rowId(req.params.id, 'Alert');
  res.json({ alert: onlyRow(await supabase.from('alerts').update({ resolved: true, resolved_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', req.user.uid).select('*'), 'Alert') });
}));

router.delete('/alerts/:id', verifyToken, route('Failed to delete alert', async (req, res) => {
  const id = rowId(req.params.id, 'Alert');
  onlyRow(await supabase.from('alerts').delete().eq('id', id).eq('user_id', req.user.uid).select('id'), 'Alert');
  res.json({ message: 'Alert deleted' });
}));

module.exports = router;
