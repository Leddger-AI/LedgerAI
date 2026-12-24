const MeetingSplit = require('../models/MeetingSplit');
const { computePersonHours } = require('./meetingCost');

const UNATTRIBUTED = 'Unattributed';

/** The splits of one person: Map of meeting id → [{ aiProject, pct }]. */
async function splitsByMeeting(ownerUid) {
  const splits = await MeetingSplit.find({ ownerUid }).select('meetingId parts').lean();
  return new Map(splits.map(({ meetingId, parts }) => [String(meetingId), parts.map(({ aiProject, pct }) => ({ aiProject, pct }))]));
}

/**
 * Person-hours per project. A split meeting gives each project its share, so
 * budgets, alerts and the pages count a meeting in the same way.
 */
function hoursByProject(meetings, splits) {
  const used = {};
  for (const m of meetings || []) {
    const parts = splits.get(String(m.id)) || [{ aiProject: m.ai_project || UNATTRIBUTED, pct: 100 }];
    for (const { aiProject, pct } of parts) used[aiProject] = (used[aiProject] || 0) + (computePersonHours(m) * pct) / 100;
  }
  for (const project of Object.keys(used)) used[project] = Math.round(used[project] * 100) / 100;
  return used;
}

module.exports = { splitsByMeeting, hoursByProject, UNATTRIBUTED };
