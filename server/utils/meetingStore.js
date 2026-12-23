// Reading and re-pricing a person's saved meetings.
const supabase = require('../supabaseClient');
const MeetingSplit = require('../models/MeetingSplit');
const { loadRates, priceMeeting, costByProject } = require('./meetingCost');

const PAGE = 1000; // Supabase returns at most this many rows per request

async function readAll(query) {
  const rows = [];
  for (;;) {
    const { data, error } = await query().order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < PAGE) return rows;
  }
}

async function inParallel(items, worker, size = 10) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(worker));
}

const readMeetings = (ownerUid, { from, to } = {}) => readAll(() => {
  let query = supabase.from('meetings').select('*').eq('user_id', ownerUid);
  if (from) query = query.gte('start_time', from.toISOString());
  if (to) query = query.lt('start_time', to.toISOString());
  return query;
});

async function savePrice(meeting, rates) {
  const price = priceMeeting({ durationMinutes: meeting.duration_minutes, attendees: meeting.attendees }, rates);
  const { error } = await supabase.from('meetings').update(price).eq('id', meeting.id).eq('user_id', meeting.user_id);
  if (error) throw error;
  Object.assign(meeting, price);
}

/**
 * A person's meetings, newest first, each with its cost shared between projects
 * (`project_costs`). Meetings saved before costs existed are priced now.
 */
async function loadMeetings(ownerUid, range) {
  const [all, splits] = await Promise.all([
    readMeetings(ownerUid, range),
    MeetingSplit.find({ ownerUid }).lean(),
  ]);
  const meetings = all.filter(meeting => !meeting.excluded);
  const unpriced = meetings.filter(meeting => meeting.cost === null || meeting.cost === undefined);
  if (unpriced.length) {
    const rates = await loadRates(ownerUid);
    await inParallel(unpriced, meeting => savePrice(meeting, rates));
  }
  const splitByMeeting = new Map(splits.map(split => [split.meetingId, split]));
  const time = meeting => new Date(meeting.start_time || meeting.created_at || 0).getTime();
  return meetings
    .map(meeting => ({ ...meeting, cost: Number(meeting.cost), project_costs: costByProject(meeting, splitByMeeting.get(meeting.id)) }))
    .sort((a, b) => time(b) - time(a));
}

/**
 * Prices meetings again with today's rates. Rate changes call this for meetings
 * that have not happened yet; past ones change only when the person asks.
 */
async function repriceMeetings(ownerUid, range) {
  const [meetings, rates] = await Promise.all([readMeetings(ownerUid, range), loadRates(ownerUid)]);
  const changed = meetings.filter(meeting => !meeting.excluded
    && Number(meeting.cost) !== priceMeeting({ durationMinutes: meeting.duration_minutes, attendees: meeting.attendees }, rates).cost);
  await inParallel(changed, meeting => savePrice(meeting, rates));
  return changed.length;
}

module.exports = { readAll, inParallel, readMeetings, loadMeetings, repriceMeetings };
