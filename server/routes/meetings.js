// Meetings, how they are priced, and which project each belongs to.
const express = require('express');
const verifyToken = require('../middleware/auth');
const supabase = require('../supabaseClient');
const MeetingRate = require('../models/MeetingRate');
const MeetingSettings = require('../models/MeetingSettings');
const MeetingSplit = require('../models/MeetingSplit');
const { logAudit } = require('../utils/audit');
const { checkCostsQuietly } = require('../utils/costAlerts');
const { InvalidRequest, route, text, number, rowId, onlyRow } = require('../utils/costRequest');
const { DEFAULT_RATE_KEY, costByProject, isTimeZone, loadRates, loadSettings, priceMeeting } = require('../utils/meetingCost');
const { loadMeetings, repriceMeetings } = require('../utils/meetingStore');
const { chooseProjects, tagColumns, retagQueue, isAiAvailable, aiModel } = require('../utils/meetingTagging');

const router = express.Router();
const MAX_PEOPLE = 500;

async function requireProject(ownerUid, name) {
  const { data, error } = await supabase.from('projects').select('name').eq('user_id', ownerUid).eq('name', name);
  if (error) throw error;
  if (!data.length) throw new InvalidRequest(`There is no project called "${name}"`);
}

/** A new rate changes meetings that have not happened yet, never past ones. */
async function applyNewRates(ownerUid) {
  await repriceMeetings(ownerUid, { from: new Date() });
  await checkCostsQuietly(ownerUid);
}

function readAttendees(list) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > MAX_PEOPLE) throw new InvalidRequest(`Attendees must be a list of at most ${MAX_PEOPLE} people`);
  return list.map(entry => {
    const person = typeof entry === 'string' ? { name: entry } : entry || {};
    const kept = {};
    for (const field of ['name', 'email', 'dept', 'level', 'region']) {
      const value = text(person[field], `Attendee ${field}`);
      if (value) kept[field] = field === 'email' ? value.toLowerCase() : value;
    }
    return kept;
  });
}

function readTimes({ startTime, endTime, durationMinutes }) {
  const start = new Date(startTime || NaN);
  if (Number.isNaN(start.getTime())) throw new InvalidRequest('A start time is required');
  const end = endTime ? new Date(endTime) : null;
  if (end && !(end >= start)) throw new InvalidRequest('The end must be after the start');
  // A paused Live Ticker meeting is shorter than its start and end suggest.
  const minutes = durationMinutes === undefined && end ? (end - start) / 60_000 : number(durationMinutes, 'Duration in minutes', { min: 1, max: 1440 });
  if (minutes < 1 || minutes > 1440) throw new InvalidRequest('A meeting can last from 1 minute to 24 hours');
  return {
    start_time: start.toISOString(),
    end_time: (end || new Date(+start + minutes * 60_000)).toISOString(),
    duration_minutes: Math.round(minutes),
  };
}

// --- Meetings ---

router.get('/meetings', verifyToken, route('Failed to fetch meetings', async (req, res) => {
  res.json({ meetings: await loadMeetings(req.user.uid) });
}));

router.post('/meetings', verifyToken, route('Failed to save meeting', async (req, res) => {
  const ownerUid = req.user.uid;
  const body = req.body || {};
  const title = text(body.title, 'Title', { required: true, max: 500 });
  const project = text(body.project, 'Project');
  if (project) await requireProject(ownerUid, project);
  const times = readTimes(body);
  const attendees = readAttendees(body.attendees);
  const settings = await loadSettings(ownerUid);
  const tag = project
    ? { project, confidence: 100, by: 'user' }
    : (await chooseProjects(ownerUid, [title], { settings })).get(title);
  const { data, error } = await supabase.from('meetings').insert({
    user_id: ownerUid, title, ...times, attendees, source: 'manual',
    ...priceMeeting({ durationMinutes: times.duration_minutes, attendees }, await loadRates(ownerUid)),
    ...tagColumns(tag, settings),
  }).select('*').single();
  if (error) throw error;
  await checkCostsQuietly(ownerUid);
  res.status(201).json({ meeting: { ...data, project_costs: costByProject(data) } });
}));

router.delete('/meetings/:id', verifyToken, route('Failed to delete meeting', async (req, res) => {
  const ownerUid = req.user.uid;
  const id = rowId(req.params.id, 'Meeting');
  const meeting = onlyRow(await supabase.from('meetings').select('id,calendar_event_id').eq('id', id).eq('user_id', ownerUid), 'Meeting');
  // A calendar meeting would come back with the next sync, so an emptied row
  // stays behind to say it is not wanted.
  const { error } = meeting.calendar_event_id
    ? await supabase.from('meetings').update({ excluded: true, title: 'Removed', attendees: [], rate_details: null, cost: 0, requires_human_review: false }).eq('id', id).eq('user_id', ownerUid)
    : await supabase.from('meetings').delete().eq('id', id).eq('user_id', ownerUid);
  if (error) throw error;
  await MeetingSplit.deleteMany({ ownerUid, meetingId: id });
  logAudit(ownerUid, 'meeting.deleted', 'meeting', id, null);
  await checkCostsQuietly(ownerUid);
  res.json({ message: 'Meeting deleted' });
}));

/** Prices past and future meetings again with today's rates, when asked to. */
router.post('/meetings/recalculate', verifyToken, route('Failed to recalculate meetings', async (req, res) => {
  const changed = await repriceMeetings(req.user.uid);
  logAudit(req.user.uid, 'meeting.recalculated', 'meeting', null, { changed });
  await checkCostsQuietly(req.user.uid);
  res.json({ changed });
}));

/** Tries again to find a project for everything waiting in the review queue. */
router.post('/meetings/retag', verifyToken, route('Failed to tag meetings', async (req, res) => {
  const tagged = await retagQueue(req.user.uid, { settings: await loadSettings(req.user.uid) });
  await checkCostsQuietly(req.user.uid);
  res.json({ tagged });
}));

// --- Which project ---

router.put('/meetings/:id/attribution', verifyToken, route('Failed to change the project', async (req, res) => {
  const ownerUid = req.user.uid;
  const id = rowId(req.params.id, 'Meeting');
  const project = text(req.body?.aiProject, 'Project', { required: true });
  await requireProject(ownerUid, project);
  const before = onlyRow(await supabase.from('meetings').select('id,title,ai_project').eq('id', id).eq('user_id', ownerUid), 'Meeting');
  const choice = { ai_project: project, ai_confidence: 100, tagged_by: 'user', requires_human_review: false };
  const meeting = onlyRow(await supabase.from('meetings').update(choice).eq('id', id).eq('user_id', ownerUid).select('*'), 'Meeting');
  await MeetingSplit.deleteMany({ ownerUid, meetingId: id }); // the whole meeting now has one project
  // Repeats of a recurring meeting should not each need the same answer.
  const { data: repeats, error } = await supabase.from('meetings')
    .update({ ai_project: project, ai_confidence: 95, tagged_by: 'history', requires_human_review: false })
    .eq('user_id', ownerUid).eq('title', before.title).eq('requires_human_review', true).select('id');
  if (error) throw error;
  logAudit(ownerUid, 'meeting.attribution_overridden', 'meeting', id, {
    oldProject: before.ai_project || null, newProject: project, overrideReason: text(req.body?.overrideReason, 'Reason', { max: 500 }), repeats: repeats.length,
  });
  await checkCostsQuietly(ownerUid);
  res.json({ meeting, alsoTagged: repeats.length });
}));

router.get('/meetings/splits', verifyToken, route('Failed to fetch splits', async (req, res) => {
  res.json({ splits: await MeetingSplit.find({ ownerUid: req.user.uid }).sort({ updatedAt: -1 }).lean() });
}));

router.post('/meetings/:id/split', verifyToken, route('Failed to split meeting', async (req, res) => {
  const ownerUid = req.user.uid;
  const id = rowId(req.params.id, 'Meeting');
  const list = req.body?.parts;
  if (!Array.isArray(list) || list.length < 2 || list.length > 10) throw new InvalidRequest('Choose from 2 to 10 projects');
  const parts = list.map(part => ({
    aiProject: text(part?.aiProject, 'Project', { required: true }),
    pct: number(part?.pct, 'Each share', { min: 0.01, max: 100 }),
  }));
  if (new Set(parts.map(part => part.aiProject)).size < parts.length) throw new InvalidRequest('Choose a different project for each share');
  const total = parts.reduce((sum, part) => sum + part.pct, 0);
  if (Math.abs(total - 100) > 0.01) throw new InvalidRequest(`The shares must add up to 100% (now ${total}%)`);
  await Promise.all(parts.map(part => requireProject(ownerUid, part.aiProject)));
  // The largest share becomes the meeting's main project.
  const main = [...parts].sort((a, b) => b.pct - a.pct)[0].aiProject;
  onlyRow(await supabase.from('meetings')
    .update({ ai_project: main, ai_confidence: 100, tagged_by: 'user', requires_human_review: false })
    .eq('id', id).eq('user_id', ownerUid).select('id'), 'Meeting');
  const split = await MeetingSplit.findOneAndUpdate(
    { ownerUid, meetingId: id }, { parts, updatedAt: new Date() }, { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  logAudit(ownerUid, 'meeting.split', 'meeting', id, { parts });
  await checkCostsQuietly(ownerUid);
  res.status(201).json({ split });
}));

// --- Settings ---

const settingsAnswer = async ownerUid => ({ ...await loadSettings(ownerUid), aiAvailable: isAiAvailable(), aiModel: isAiAvailable() ? aiModel() : null });

router.get('/meeting-settings', verifyToken, route('Failed to fetch settings', async (req, res) => {
  res.json(await settingsAnswer(req.user.uid));
}));

router.put('/meeting-settings', verifyToken, route('Failed to save settings', async (req, res) => {
  const ownerUid = req.user.uid;
  const body = req.body || {};
  const changes = {};
  if (body.confidenceThreshold !== undefined) changes.confidenceThreshold = number(body.confidenceThreshold, 'Confidence', { max: 100 });
  if (body.expensiveMeetingCost !== undefined) changes.expensiveMeetingCost = number(body.expensiveMeetingCost, 'Meeting cost');
  if (body.aiTagging !== undefined) {
    if (typeof body.aiTagging !== 'boolean') throw new InvalidRequest('AI tagging must be on or off');
    changes.aiTagging = body.aiTagging;
  }
  if (body.timeZone !== undefined) {
    if (!isTimeZone(body.timeZone)) throw new InvalidRequest('Unknown time zone');
    changes.timeZone = body.timeZone;
  }
  const rate = body.defaultHourlyRate === undefined ? undefined : number(body.defaultHourlyRate, 'Hourly rate', { max: 100_000 });
  const before = await loadSettings(ownerUid);
  if (Object.keys(changes).length) await MeetingSettings.updateOne({ ownerUid }, { $set: changes }, { upsert: true });
  if (rate !== undefined && rate !== before.defaultHourlyRate) {
    await MeetingRate.updateOne({ ownerUid, ...DEFAULT_RATE_KEY }, { hourlyRate: rate, updatedAt: new Date() }, { upsert: true });
    await repriceMeetings(ownerUid, { from: new Date() });
  }
  const answer = await settingsAnswer(ownerUid);
  if (answer.confidenceThreshold !== before.confidenceThreshold || (answer.aiTagging && !before.aiTagging)) {
    await retagQueue(ownerUid, { settings: answer });
  }
  if (Object.keys(changes).some(key => key !== 'timeZone') || rate !== undefined) logAudit(ownerUid, 'meeting_settings.saved', 'meeting_settings', null, { ...changes, defaultHourlyRate: rate });
  await checkCostsQuietly(ownerUid);
  res.json(answer);
}));

// --- Department rates ---

router.get('/rates', verifyToken, route('Failed to fetch rates', async (req, res) => {
  const [rates, settings] = await Promise.all([
    MeetingRate.find({ ownerUid: req.user.uid }).sort({ dept: 1, level: 1 }).lean(), loadSettings(req.user.uid),
  ]);
  const isDefault = rate => Object.keys(DEFAULT_RATE_KEY).every(key => rate[key] === 'default');
  res.json({ rates: rates.filter(rate => !isDefault(rate)), defaultHourlyRate: settings.defaultHourlyRate });
}));

router.post('/rates', verifyToken, route('Failed to save rate', async (req, res) => {
  const ownerUid = req.user.uid;
  const hourlyRate = number(req.body?.hourlyRate, 'Hourly rate', { max: 100_000 });
  const key = {
    dept: text(req.body.dept, 'Department') || 'default',
    level: text(req.body.level, 'Level') || 'default',
    region: text(req.body.region, 'Region') || 'default',
  };
  const rate = await MeetingRate.findOneAndUpdate({ ownerUid, ...key }, { hourlyRate, updatedAt: new Date() }, { upsert: true, new: true });
  logAudit(ownerUid, 'rate.upserted', 'meeting_rate', rate._id, { ...key, hourlyRate });
  await applyNewRates(ownerUid);
  res.status(201).json({ rate });
}));

router.delete('/rates/:id', verifyToken, route('Failed to delete rate', async (req, res) => {
  if (!/^[0-9a-f]{24}$/i.test(req.params.id)) throw new InvalidRequest('Rate not found', 404);
  const rate = await MeetingRate.findOneAndDelete({ _id: req.params.id, ownerUid: req.user.uid });
  if (!rate) throw new InvalidRequest('Rate not found', 404);
  logAudit(req.user.uid, 'rate.deleted', 'meeting_rate', req.params.id, null);
  await applyNewRates(req.user.uid);
  res.json({ message: 'Rate deleted' });
}));

// --- Team members ---

function readMember(body = {}) {
  const email = text(body.email, 'Email');
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) throw new InvalidRequest('Enter a valid email address');
  return {
    name: text(body.name, 'Name', { required: true }),
    email: email && email.toLowerCase(),
    role: text(body.role, 'Role'),
    dept: text(body.dept, 'Department'),
    // Empty means: use the department's rate.
    hourly_rate: body.hourlyRate === null || body.hourlyRate === undefined || body.hourlyRate === '' ? null : number(body.hourlyRate, 'Hourly rate', { max: 100_000 }),
  };
}

function memberSaved(result) {
  if (result.error?.code === '23505') throw new InvalidRequest('Someone in your team already has this email address', 409);
  return onlyRow(result, 'Team member');
}

router.get('/team', verifyToken, route('Failed to fetch team', async (req, res) => {
  const { data, error } = await supabase.from('team_members').select('*').eq('user_id', req.user.uid).order('name');
  if (error) throw error;
  res.json({ members: data });
}));

router.post('/team', verifyToken, route('Failed to save team member', async (req, res) => {
  const member = memberSaved(await supabase.from('team_members').insert({ ...readMember(req.body), user_id: req.user.uid }).select('*'));
  logAudit(req.user.uid, 'team_member.created', 'team_member', member.id, null);
  await applyNewRates(req.user.uid);
  res.status(201).json({ member });
}));

router.put('/team/:id', verifyToken, route('Failed to save team member', async (req, res) => {
  const id = rowId(req.params.id, 'Team member');
  const member = memberSaved(await supabase.from('team_members')
    .update({ ...readMember(req.body), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', req.user.uid).select('*'));
  logAudit(req.user.uid, 'team_member.updated', 'team_member', id, { hourlyRate: member.hourly_rate });
  await applyNewRates(req.user.uid);
  res.json({ member });
}));

router.delete('/team/:id', verifyToken, route('Failed to remove team member', async (req, res) => {
  const id = rowId(req.params.id, 'Team member');
  onlyRow(await supabase.from('team_members').delete().eq('id', id).eq('user_id', req.user.uid).select('id'), 'Team member');
  logAudit(req.user.uid, 'team_member.deleted', 'team_member', id, null);
  await applyNewRates(req.user.uid);
  res.json({ message: 'Team member removed' });
}));

module.exports = router;
