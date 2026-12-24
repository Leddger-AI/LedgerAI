// How long each team member really sat in meetings. A meeting counts for a
// member when their email is among its guests; nobody is matched by name.
const supabase = require('../supabaseClient');
const { currentBudgetMonth } = require('./meetingCost');

const PAGE = 1000; // Supabase returns at most this many rows per request
const emailOf = (value) => String(value || '').trim().toLowerCase();
const guestEmails = (meeting) => new Set((Array.isArray(meeting.attendees) ? meeting.attendees : []).map((guest) => emailOf(guest?.email)).filter(Boolean));

/** One person's meetings that have started, newest first. */
async function meetingsHeld(ownerUid, now = new Date()) {
  const rows = [];
  for (;;) {
    const { data, error } = await supabase.from('meetings').select('id,title,start_time,duration_minutes,attendees')
      .eq('user_id', ownerUid).lte('start_time', now.toISOString())
      .order('start_time', { ascending: false }).order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < PAGE) return rows;
  }
}

/**
 * measured: Map of member id → { hours, monthHours, meetings } or null without
 * an email. coverage says how many meetings name their guests by email at all.
 * The month is the UTC month, as for time budgets.
 */
function measureTeam(members, meetings, now = new Date()) {
  const { monthStart } = currentBudgetMonth(now);
  const minutes = new Map();
  let withEmails = 0;
  for (const meeting of meetings) {
    const emails = guestEmails(meeting);
    if (emails.size) withEmails += 1;
    const inMonth = new Date(meeting.start_time) >= new Date(monthStart);
    for (const email of emails) {
      const sum = minutes.get(email) || { all: 0, month: 0, meetings: 0 };
      const length = Number(meeting.duration_minutes) || 0;
      sum.all += length;
      sum.month += inMonth ? length : 0;
      sum.meetings += 1;
      minutes.set(email, sum);
    }
  }
  const hours = (mins) => Math.round((mins / 60) * 100) / 100;
  const measured = new Map(members.map((member) => {
    const email = emailOf(member.email);
    const sum = minutes.get(email) || { all: 0, month: 0, meetings: 0 };
    return [String(member._id), email ? { hours: hours(sum.all), monthHours: hours(sum.month), meetings: sum.meetings } : null];
  }));
  return { measured, coverage: { meetings: meetings.length, withEmails } };
}

/** The meetings one member attended, for the list behind the number. */
const attendedBy = (email, meetings) => (emailOf(email) ? meetings.filter((meeting) => guestEmails(meeting).has(emailOf(email))) : []);

module.exports = { meetingsHeld, measureTeam, attendedBy };
