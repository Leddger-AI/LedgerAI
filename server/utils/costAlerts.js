// Alerts the product creates by itself. `dedupe_key` keeps each to one row, so
// an alert someone resolved is not raised again for the same reason.
const supabase = require('../supabaseClient');
const ProjectBudget = require('../models/ProjectBudget');
const { cents, currentMonth, loadSettings } = require('./meetingCost');
const { loadMeetings } = require('./meetingStore');

const DAY = 86_400_000;
const money = value => `$${Number(value).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })}`;

async function saveAlerts(ownerUid, alerts) {
  if (!alerts.length) return;
  const { error } = await supabase.from('alerts').upsert(
    alerts.map(({ key, ...alert }) => ({ ...alert, user_id: ownerUid, dedupe_key: key, resolved: false })),
    { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
  );
  if (error) throw error;
}

/** Spend per project from meetings that have started this month. */
async function monthSpend(ownerUid, timeZone, now = new Date()) {
  const month = currentMonth(timeZone, now);
  const meetings = await loadMeetings(ownerUid, { from: month.start, to: month.end });
  const projects = new Map();
  for (const meeting of meetings) {
    const field = new Date(meeting.start_time) <= now ? 'spent' : 'planned';
    for (const { project, cost } of meeting.project_costs) {
      const row = projects.get(project) || { spent: 0, planned: 0 };
      row[field] = cents(row[field] + cost);
      projects.set(project, row);
    }
  }
  return { month, meetings, projects };
}

/** Creates or clears budget and expensive-meeting alerts to match today's numbers. */
async function checkCosts(ownerUid, now = new Date()) {
  const settings = await loadSettings(ownerUid);
  const [{ month, projects }, budgets, around, { data: open, error }] = await Promise.all([
    monthSpend(ownerUid, settings.timeZone, now),
    ProjectBudget.find({ ownerUid }).lean(),
    loadMeetings(ownerUid, { from: new Date(now - 7 * DAY), to: new Date(+now + 7 * DAY) }),
    supabase.from('alerts').select('id,dedupe_key').eq('user_id', ownerUid).eq('resolved', false).like('dedupe_key', 'budget:%'),
  ]);
  if (error) throw error;

  const alerts = [];
  for (const { project, monthlyCap } of budgets) {
    const spent = projects.get(project)?.spent || 0;
    if (!(monthlyCap > 0) || spent < monthlyCap * 0.8) continue;
    const over = spent >= monthlyCap;
    alerts.push({
      key: `budget:${month.key}:${over ? 'over' : 'near'}:${project}`,
      type: over ? 'danger' : 'warning',
      title: over ? `${project} has reached its monthly cap` : `${project} is close to its monthly cap`,
      description: `${money(spent)} of ${money(monthlyCap)} spent on meetings this month (${Math.round((spent / monthlyCap) * 100)}%).`,
    });
  }
  const budgetKeys = new Set(alerts.map(alert => alert.key));
  // No longer true, for example after the cap was raised. Removed, not resolved,
  // so it can be raised again if it becomes true again.
  const stale = (open || []).filter(alert => !budgetKeys.has(alert.dedupe_key)).map(alert => alert.id);
  if (stale.length) await supabase.from('alerts').delete().eq('user_id', ownerUid).in('id', stale);

  if (settings.expensiveMeetingCost > 0) {
    for (const meeting of around.filter(item => item.cost >= settings.expensiveMeetingCost)) {
      const people = meeting.rate_details?.people?.length || meeting.attendees?.length || 1;
      alerts.push({
        key: `expensive:${meeting.id}`,
        type: 'warning',
        title: `Expensive meeting: ${meeting.title}`,
        description: `${money(meeting.cost)} for ${meeting.duration_minutes} minutes with ${people} ${people === 1 ? 'person' : 'people'}. You asked to be told about meetings of ${money(settings.expensiveMeetingCost)} or more.`,
      });
    }
  }
  await saveAlerts(ownerUid, alerts);
}

/** For use after a change: a failed check never fails the change itself. */
const checkCostsQuietly = ownerUid => checkCosts(ownerUid)
  .catch(error => console.error('Cost alerts check failed:', error.message));

const raiseSyncAlert = (ownerUid, description) => saveAlerts(ownerUid, [{
  key: `calendar-sync:${new Date().toISOString().slice(0, 10)}`,
  type: 'danger',
  title: 'Google Calendar is not updating',
  description,
}]);

async function clearSyncAlerts(ownerUid) {
  const { error } = await supabase.from('alerts').update({ resolved: true, resolved_at: new Date().toISOString() })
    .eq('user_id', ownerUid).eq('resolved', false).like('dedupe_key', 'calendar-sync:%');
  if (error) throw error;
}

module.exports = { monthSpend, checkCosts, checkCostsQuietly, raiseSyncAlert, clearSyncAlerts };
