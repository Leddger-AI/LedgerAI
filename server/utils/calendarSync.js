// Copies meetings from Google Calendar. Each event has one row, found by its
// event ID, so running a sync twice changes nothing the second time.
const supabase = require('../supabaseClient');
const CalendarConnection = require('../models/CalendarConnection');
const MeetingSplit = require('../models/MeetingSplit');
const Project = require('../models/Project');
const RemovedCalendarEvent = require('../models/RemovedCalendarEvent');
const { UNATTRIBUTED, fallbackClassifyMeeting } = require('./aiClassifier');
const { checkBudgetAlerts } = require('./budgetAlerts');
const { ReconnectNeeded, SyncTokenExpired, listEvents } = require('./googleCalendar');
const { reviewBelow } = require('./userSettings');

const DAY = 86_400_000;
const PAST_DAYS = 90;
const FUTURE_DAYS = 60;
// The window is fixed when a full sync runs, so it is run again to move it along.
const FULL_SYNC_EVERY = 7 * DAY;
const LOCK_FOR = 10 * 60_000;
const PAGE = 1000; // Supabase returns at most this many rows per request
const SYNC_ALERT = 'calendar_sync';

async function readAll(query) {
  const rows = [];
  for (;;) {
    const { data, error } = await query().order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

async function inParallel(items, worker, size = 10) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(worker));
}

/** The columns for a Google event, or null if it is not a meeting with others. */
function meetingFromEvent(event) {
  if (event.status === 'cancelled' || !event.start?.dateTime || !event.end?.dateTime) return null; // removed, or all day
  const guests = (event.attendees || []).filter(guest => !guest.resource); // rooms are not people
  if (guests.find(guest => guest.self)?.responseStatus === 'declined') return null;
  const attendees = guests.filter(guest => guest.responseStatus !== 'declined').flatMap(guest => [
    { ...(guest.displayName && { name: guest.displayName }), email: String(guest.email || '').toLowerCase() },
    ...Array.from({ length: Number(guest.additionalGuests) || 0 }, () => ({ name: `Guest of ${guest.displayName || guest.email}` })),
  ]);
  // When the guest list is hidden, only the person themself is in it.
  const { organizer } = event;
  if (guests.length === 1 && guests[0].self && organizer?.email && !organizer.self && !organizer.email.endsWith('calendar.google.com')) {
    attendees.push({ ...(organizer.displayName && { name: organizer.displayName }), email: organizer.email.toLowerCase() });
  }
  const start = new Date(event.start.dateTime);
  const end = new Date(event.end.dateTime);
  const minutes = Math.round((end - start) / 60_000);
  if (attendees.length < 2 || !(minutes > 0) || minutes >= 1440) return null;
  return {
    title: (event.summary || 'Untitled meeting').slice(0, 500),
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    duration_minutes: minutes,
    attendees,
    calendar_event_id: event.id,
  };
}

const people = attendees => (attendees || []).map(person => person.email || person.name).sort().join('\n');

async function rowsForEvents(ownerUid, ids) {
  const rows = [];
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await supabase.from('meetings').select('*').eq('user_id', ownerUid).in('calendar_event_id', ids.slice(i, i + 50));
    if (error) throw error;
    rows.push(...data);
  }
  return rows;
}

// A deleted series can arrive as its own ID only; its meetings have that ID plus
// an underscore and their start time.
async function rowsOfRemovedSeries(ownerUid, ids) {
  const rows = [];
  await inParallel(ids.filter(id => !/_\d{8}/.test(id)), async id => {
    const { data, error } = await supabase.from('meetings').select('*').eq('user_id', ownerUid)
      .like('calendar_event_id', `${id.replace(/[\\%_]/g, '\\$&')}\\_%`);
    if (error) throw error;
    rows.push(...data);
  });
  return rows;
}

async function removeMeetings(ownerUid, ids) {
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const { error } = await supabase.from('meetings').delete().eq('user_id', ownerUid).in('id', batch);
    if (error) throw error;
    await MeetingSplit.deleteMany({ ownerUid, meetingId: { $in: batch } });
  }
}

const sameTitle = title => String(title || '').trim().toLowerCase();

/**
 * Chooses a project for each title: the one already settled on for meetings with
 * that title, else words from the person's own projects. Nothing leaves the server.
 */
async function projectChooser(ownerUid) {
  const [projects, settled, sureFrom] = await Promise.all([
    Project.find({ ownerUid, status: { $ne: 'Archived' } }).select('name code description').lean(),
    readAll(() => supabase.from('meetings').select('id,title,ai_project').eq('user_id', ownerUid).eq('requires_human_review', false)),
    reviewBelow(ownerUid),
  ]);
  const names = new Set(projects.map(project => project.name));
  const before = new Map();
  for (const { title, ai_project: project } of settled) {
    if (!names.has(project)) continue;
    const key = sameTitle(title);
    before.set(key, before.has(key) && before.get(key) !== project ? null : project); // null: they disagree
  }
  return title => {
    const known = before.get(sameTitle(title));
    if (known) return { ai_project: known, ai_confidence: 95, requires_human_review: false };
    const guess = fallbackClassifyMeeting(title, '', projects);
    return { ai_project: guess.project_name, ai_confidence: guess.confidence_score, requires_human_review: guess.confidence_score < sureFrom };
  };
}

async function saveEvents(ownerUid, events, window) {
  if (!window && !events.length) return { added: 0, updated: 0, removed: 0 };
  const removedHere = new Set((await RemovedCalendarEvent.find({ ownerUid }).lean()).map(row => row.eventId));
  const wanted = new Map(); // the last entry for an event is the current one
  for (const event of events) if (!removedHere.has(event.id)) wanted.set(event.id, meetingFromEvent(event));
  const existing = window
    ? await readAll(() => supabase.from('meetings').select('*').eq('user_id', ownerUid).not('calendar_event_id', 'is', null))
    : await rowsForEvents(ownerUid, [...wanted.keys()]);
  const byEvent = new Map(existing.map(row => [row.calendar_event_id, row]));

  const chooseProject = await projectChooser(ownerUid);
  const added = [];
  const updates = [];
  for (const meeting of wanted.values()) {
    if (!meeting) continue;
    const row = byEvent.get(meeting.calendar_event_id);
    if (!row) { added.push({ ...meeting, ...chooseProject(meeting.title), user_id: ownerUid, source: 'google' }); continue; }
    const changes = {};
    if (row.title !== meeting.title) {
      changes.title = meeting.title;
      // A project that is settled stays when the event is renamed.
      if (row.requires_human_review) Object.assign(changes, chooseProject(meeting.title));
    }
    if (new Date(row.start_time).getTime() !== new Date(meeting.start_time).getTime()) changes.start_time = meeting.start_time;
    if (new Date(row.end_time).getTime() !== new Date(meeting.end_time).getTime()) changes.end_time = meeting.end_time;
    if (row.source !== 'google') changes.source = 'google'; // connected again
    if (row.duration_minutes !== meeting.duration_minutes) changes.duration_minutes = meeting.duration_minutes;
    if (people(row.attendees) !== people(meeting.attendees)) changes.attendees = meeting.attendees;
    if (Object.keys(changes).length) updates.push({ row, changes });
  }

  // Everything slow is done; stop here if the person disconnected meanwhile.
  if (!await CalendarConnection.exists({ ownerUid })) return { added: 0, updated: 0, removed: 0 };

  for (let i = 0; i < added.length; i += 200) {
    const { error } = await supabase.from('meetings').upsert(added.slice(i, i + 200), { onConflict: 'user_id,calendar_event_id' });
    if (error) throw error;
  }
  await inParallel(updates, async ({ row, changes }) => {
    const { error } = await supabase.from('meetings').update(changes).eq('id', row.id).eq('user_id', ownerUid);
    if (error) throw error;
  });

  const gone = existing.filter(row => {
    if (wanted.has(row.calendar_event_id)) return !wanted.get(row.calendar_event_id);
    // A full list that no longer has the event: it was deleted, or its series was.
    return window && row.source === 'google' && new Date(row.start_time) >= window.timeMin && new Date(row.start_time) < window.timeMax;
  });
  if (!window) {
    const cancelled = events.filter(event => event.status === 'cancelled' && !byEvent.has(event.id)).map(event => event.id);
    gone.push(...(await rowsOfRemovedSeries(ownerUid, cancelled)).filter(row => !wanted.has(row.calendar_event_id)));
  }
  await removeMeetings(ownerUid, gone.map(row => row.id));

  const touched = new Set([...added, ...updates.map(({ row, changes }) => ({ ...row, ...changes }))].map(meeting => meeting.ai_project));
  touched.delete(UNATTRIBUTED);
  for (const project of touched) await checkBudgetAlerts(ownerUid, project); // never throws
  return { added: added.length, updated: updates.length, removed: gone.length };
}

async function runSync(connection, now) {
  const window = { timeMin: new Date(now - PAST_DAYS * DAY), timeMax: new Date(now + FUTURE_DAYS * DAY) };
  const isDue = !connection.syncToken || !connection.lastFullSyncAt || now - connection.lastFullSyncAt > FULL_SYNC_EVERY;
  let list;
  let full = isDue;
  if (!isDue) {
    try { list = await listEvents(connection, { syncToken: connection.syncToken }); }
    catch (error) {
      if (!(error instanceof SyncTokenExpired)) throw error;
      full = true;
    }
  }
  if (full) list = await listEvents(connection, window);
  const result = await saveEvents(connection.ownerUid, list.events, full ? window : null);
  // Saved last: if anything above fails, the next sync gets the same changes again.
  // Not saved over a connection that was made again meanwhile.
  await CalendarConnection.updateOne({ _id: connection._id, connectedAt: connection.connectedAt }, {
    syncToken: list.syncToken, lastSyncAt: new Date(now), ...(full && { lastFullSyncAt: new Date(now) }),
    lastError: null, failures: 0, needsReconnect: false,
  });
  return result;
}

/** One open alert at a time, resolved when syncing works again. */
async function setSyncAlert(ownerUid, description) {
  const alerts = () => supabase.from('alerts');
  if (!description) {
    const { error } = await alerts().update({ resolved: true }).eq('user_id', ownerUid).eq('type', SYNC_ALERT).eq('resolved', false);
    if (error) throw error;
    return;
  }
  const { data, error } = await alerts().select('id').eq('user_id', ownerUid).eq('type', SYNC_ALERT).eq('resolved', false).limit(1);
  if (error) throw error;
  if (data.length) return;
  const { error: failed } = await alerts().insert({ user_id: ownerUid, type: SYNC_ALERT, title: 'Google Calendar is not updating', description, resolved: false });
  if (failed) throw failed;
}

/** Syncs one person's calendar. Never throws: the outcome is in the result. */
async function syncCalendar(ownerUid, now = Date.now()) {
  const connection = await CalendarConnection.findOneAndUpdate(
    { ownerUid, $or: [{ syncStartedAt: null }, { syncStartedAt: { $lt: new Date(Date.now() - LOCK_FOR) } }] },
    { syncStartedAt: new Date() },
    { new: true },
  );
  if (!connection) return { ok: false, reason: await CalendarConnection.exists({ ownerUid }) ? 'busy' : 'not_connected' };
  try {
    const result = await runSync(connection, now);
    await setSyncAlert(ownerUid, null).catch(error => console.error('Sync alert not resolved:', error.message));
    return { ok: true, ...result };
  } catch (error) {
    const needsReconnect = error instanceof ReconnectNeeded;
    const needsUpdate = ['42703', '42P10', 'PGRST204'].includes(error.code); // a missing column or index
    console.error('Calendar sync failed:', error.message);
    let message = 'Google Calendar could not be read. It will be tried again automatically.';
    if (needsReconnect) message = 'Google needs your permission again. Reconnect the calendar.';
    if (needsUpdate) message = 'The database needs an update before meetings can be imported. An administrator must run server/supabase_schema.sql.';
    const saved = await CalendarConnection.findOneAndUpdate({ _id: connection._id }, { $set: { lastError: message, needsReconnect }, $inc: { failures: 1 } }, { new: true });
    // One failed try is usually a short network problem.
    if (saved && (needsReconnect || saved.failures >= 3)) {
      await setSyncAlert(ownerUid, message).catch(alertError => console.error('Sync alert not saved:', alertError.message));
    }
    return { ok: false, reason: needsReconnect ? 'reconnect' : 'failed', message };
  } finally {
    await CalendarConnection.updateOne({ _id: connection._id }, { syncStartedAt: null });
  }
}

/** Keeps meetings already copied when a calendar is disconnected or replaced. */
async function keepCopiedMeetings(ownerUid) {
  const { error } = await supabase.from('meetings').update({ source: 'imported' }).eq('user_id', ownerUid).eq('source', 'google');
  if (error) throw error;
}

/** Run by the scheduler. */
async function syncAllCalendars() {
  const connections = await CalendarConnection.find({ needsReconnect: { $ne: true } }).select('ownerUid').lean();
  await inParallel(connections, ({ ownerUid }) => syncCalendar(ownerUid), 3);
}

module.exports = { meetingFromEvent, keepCopiedMeetings, syncCalendar, syncAllCalendars };
