// The only place a meeting's cost is worked out:
//   hours x the sum of each attendee's hourly rate.
// An attendee's rate is their own (team member, matched by email), else their
// department's, else the default.
const supabase = require('../supabaseClient');
const MeetingRate = require('../models/MeetingRate');
const MeetingSettings = require('../models/MeetingSettings');

const FALLBACK_HOURLY_RATE = 75;
const UNASSIGNED = 'Unassigned';
const DEFAULT_RATE_KEY = { dept: 'default', level: 'default', region: 'default' };

const cents = value => Math.round((value + Number.EPSILON) * 100) / 100;
const lower = value => String(value || '').trim().toLowerCase();

/** Everything needed to price meetings, read once per request or sync. */
async function loadRates(ownerUid) {
  const [{ data: members, error }, rates] = await Promise.all([
    supabase.from('team_members').select('*').eq('user_id', ownerUid),
    MeetingRate.find({ ownerUid }).lean(),
  ]);
  if (error) throw error;
  const isDefault = rate => ['dept', 'level', 'region'].every(key => rate[key] === 'default');
  return {
    membersByEmail: new Map((members || []).filter(m => m.email).map(m => [lower(m.email), m])),
    departmentRates: rates.filter(rate => !isDefault(rate)),
    defaultRate: rates.find(isDefault)?.hourlyRate ?? FALLBACK_HOURLY_RATE,
  };
}

// The most specific saved rate that fits: a rate for a level or region is only
// used for someone known to have that level or region.
function departmentRate(rates, { dept, level, region }) {
  if (!dept) return null;
  const fits = rates.filter(rate => lower(rate.dept) === lower(dept)
    && [[rate.level, level], [rate.region, region]].every(([saved, own]) => saved === 'default' || lower(saved) === lower(own)));
  const detail = rate => (rate.level !== 'default') * 2 + (rate.region !== 'default');
  return fits.sort((a, b) => detail(b) - detail(a))[0] || null;
}

function attendeeRate(attendee, rates) {
  const member = rates.membersByEmail.get(lower(attendee.email));
  const name = member?.name || attendee.name || attendee.email || 'Guest';
  if (member && member.hourly_rate !== null && member.hourly_rate !== undefined) {
    return { name, rate: Number(member.hourly_rate), from: 'member' };
  }
  const department = departmentRate(rates.departmentRates, { ...attendee, dept: member?.dept || attendee.dept });
  if (department) return { name, rate: department.hourlyRate, from: 'department' };
  return { name, rate: rates.defaultRate, from: 'default' };
}

/** Returns the columns to store: the cost and the rates it was built from. */
function priceMeeting({ durationMinutes, attendees }, rates) {
  const people = (Array.isArray(attendees) && attendees.length ? attendees : [{ name: 'You' }])
    .map(attendee => attendeeRate(typeof attendee === 'object' && attendee ? attendee : { name: String(attendee) }, rates));
  const minutes = Math.max(0, Number(durationMinutes) || 0);
  const hourlyTotal = people.reduce((sum, person) => sum + person.rate, 0);
  return {
    cost: cents((minutes / 60) * hourlyTotal),
    rate_details: { minutes, hourlyTotal: cents(hourlyTotal), people },
  };
}

/** Shares a meeting's cost between its projects, to the cent. */
function costByProject(meeting, split) {
  const cost = Number(meeting.cost) || 0;
  if (!split?.parts?.length) return [{ project: meeting.ai_project || UNASSIGNED, pct: 100, cost }];
  let left = cost;
  return split.parts.map(({ aiProject, pct }, index) => {
    const share = index === split.parts.length - 1 ? cents(left) : cents((cost * pct) / 100);
    left -= share;
    return { project: aiProject, pct, cost: share };
  });
}

// --- Settings ---

async function loadSettings(ownerUid) {
  const [saved, rate] = await Promise.all([
    MeetingSettings.findOne({ ownerUid }).lean(),
    MeetingRate.findOne({ ownerUid, ...DEFAULT_RATE_KEY }).lean(),
  ]);
  return {
    defaultHourlyRate: rate?.hourlyRate ?? FALLBACK_HOURLY_RATE,
    confidenceThreshold: saved?.confidenceThreshold ?? 70,
    expensiveMeetingCost: saved?.expensiveMeetingCost ?? 500,
    timeZone: saved?.timeZone || null,
    aiTagging: saved?.aiTagging ?? false,
  };
}

function isTimeZone(value) {
  try { return Boolean(value && new Intl.DateTimeFormat('en-US', { timeZone: value })); }
  catch { return false; }
}

// Milliseconds the zone is ahead of UTC at that moment.
function zoneOffset(time, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(time).map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(time / 1000) * 1000;
}

/** The current month where the person is: its name, start and end. */
function currentMonth(timeZone, now = new Date()) {
  const zone = isTimeZone(timeZone) ? timeZone : 'UTC';
  const here = new Date(now.getTime() + zoneOffset(now.getTime(), zone));
  const midnight = (year, month) => {
    const wall = Date.UTC(year, month, 1);
    // Asked twice, because the first guess can be on the other side of a clock change.
    const guess = wall - zoneOffset(wall, zone);
    return new Date(wall - zoneOffset(guess, zone));
  };
  const [year, month] = [here.getUTCFullYear(), here.getUTCMonth()];
  return {
    key: `${year}-${String(month + 1).padStart(2, '0')}`,
    start: midnight(year, month),
    end: midnight(year, month + 1),
  };
}

module.exports = {
  DEFAULT_RATE_KEY, FALLBACK_HOURLY_RATE, UNASSIGNED,
  cents, loadRates, priceMeeting, costByProject, loadSettings, isTimeZone, currentMonth,
};
