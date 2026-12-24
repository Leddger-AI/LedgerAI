// Meeting time in person-hours (length × attendees), never money. Today, Time
// overview and Reports all count with these functions, so a number shown on two
// pages is always the same. Weeks start on Monday, in the person's own time zone.
export const NO_PROJECT = 'Unattributed';
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const PERIODS = [
  { id: 'week', label: 'This week', weeks: 1 },
  { id: '4-weeks', label: 'Last 4 weeks', weeks: 4 },
  { id: '12-weeks', label: 'Last 12 weeks', weeks: 12 },
  { id: 'all', label: 'All meetings' },
];
export const REPORT_PERIODS = [PERIODS[0], { id: 'month', label: 'This month' }, { id: 'last-month', label: 'Last month' }, ...PERIODS.slice(1)];

const pad = (n) => String(n).padStart(2, '0');
/** 2026-12-24, in local time. */
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Monday 00:00 of the week `d` is in, `add` weeks later. */
export function weekStart(d, add = 0) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + add * 7);
}

/** A local date from 2026-12-24, or null when it is not a real one. */
export function parseDay(text) {
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || '') || [];
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return dayKey(date) === text ? date : null;
}

export const startOf = (m) => {
  const d = m.start_time ? new Date(m.start_time) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const endOf = (m) => new Date(startOf(m).getTime() + (m.minutes || 0) * 60_000);
export const projectOf = (m) => (!m.project || m.project === 'Unassigned' ? NO_PROJECT : m.project);

/** The projects a meeting counts for: one, or each part of a split. */
export const partsOf = (m) => (m.split?.length ? m.split : [{ project: projectOf(m), pct: 100 }]);
/** A project's share of a meeting, in person-hours. */
export const hoursFor = (m, project) => ((Number(m.hours) || 0) * (partsOf(m).find((p) => p.project === project)?.pct || 0)) / 100;
export const isIn = (m, project) => partsOf(m).some((p) => p.project === project);
export const projectName = (project) => (project === NO_PROJECT ? 'No project' : project);
/** "Mobile app", "No project" or "Mobile app 60%, Hiring 40%" */
export const projectLabel = (m) => partsOf(m)
  .map(({ project, pct }) => `${projectName(project)}${pct < 100 ? ` ${pct}%` : ''}`).join(', ');

export const sumHours = (list) => list.reduce((sum, m) => sum + (Number(m.hours) || 0), 0);
/** 12.5 → "12.5 h" */
export const formatHours = (h) => `${(Number(h) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;

/** [tone, words] for a time budget that is used for `pct` percent. */
export const budgetState = ({ pct, usedHours, monthlyHours }) => {
  if (usedHours > monthlyHours) return ['bad', `Over by ${formatHours(usedHours - monthlyHours)}, ${pct}%`];
  if (pct >= 100) return ['bad', 'Used up, 100%'];
  return pct >= 80 ? ['warn', `Close, ${pct}%`] : ['good', `${pct}%`];
};

/** 90 → "1 h 30 min" */
export const formatLength = (minutes) => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`]
  .filter(Boolean).join(' ') || '0 min';
/** "10:00", in the person's own time zone and style. */
export const clockTime = (time) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** The first moment of a period and of what comes after it: an id from PERIODS or
    REPORT_PERIODS, or a day for the week it is in. null for all time. */
export function rangeOf(period, now = new Date()) {
  const day = parseDay(period);
  if (day) return { from: weekStart(day), to: weekStart(day, 1) };
  const monthsAgo = { month: 0, 'last-month': 1 }[period];
  if (monthsAgo !== undefined) {
    const first = (add) => new Date(now.getFullYear(), now.getMonth() - monthsAgo + add, 1);
    return { from: first(0), to: first(1) };
  }
  const weeks = PERIODS.find((p) => p.id === period)?.weeks;
  return weeks ? { from: weekStart(now, 1 - weeks), to: weekStart(now, 1) } : null;
}
export const between = (meetings, { from, to }) => meetings.filter((m) => { const d = startOf(m); return d && d >= from && d < to; });
/** Meetings that start in `weeks` whole weeks from the Monday `from`. */
export const inWeeks = (meetings, from, weeks = 1) => between(meetings, { from, to: weekStart(from, weeks) });
export function inPeriod(meetings, period, now = new Date()) {
  const range = rangeOf(period, now);
  return range ? between(meetings, range) : meetings;
}

/** Hours per week for the last `count` weeks, oldest first; this week is the last. */
export function byWeek(meetings, count = 12, now = new Date()) {
  return Array.from({ length: count }, (_, i) => {
    const from = weekStart(now, i - count + 1);
    return { from, hours: sumHours(between(meetings, { from, to: weekStart(from, 1) })) };
  });
}

export const weekdayOf = (m) => { const d = startOf(m); return d ? (d.getDay() + 6) % 7 : null; };
/** Hours per weekday, Monday first. */
export const byWeekday = (meetings) => WEEKDAYS.map((name, i) => ({ name, hours: sumHours(meetings.filter((m) => weekdayOf(m) === i)) }));

/** Hours per project, largest first. A split meeting gives each project its share. */
export function byProject(meetings) {
  const hours = new Map();
  meetings.forEach((m) => partsOf(m).forEach(({ project }) => hours.set(project, (hours.get(project) || 0) + hoursFor(m, project))));
  return [...hours].map(([name, h]) => ({ name, hours: h })).sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
}

/** What one project used: all time, and this UTC month, the month budgets and alerts count. */
export function projectUse(meetings, name, now = new Date()) {
  const list = meetings.filter((m) => isIn(m, name)).sort((a, b) => new Date(b.start_time || 0) - new Date(a.start_time || 0));
  const month = now.toISOString().slice(0, 7);
  const sum = (some) => some.reduce((total, m) => total + hoursFor(m, name), 0);
  return { list, hours: sum(list), monthHours: sum(list.filter((m) => startOf(m)?.toISOString().slice(0, 7) === month)) };
}

/** The next meetings, one that is running now included. */
export function nextMeetings(meetings, count = 3, now = new Date()) {
  return meetings
    .filter((m) => startOf(m) && (startOf(m) > now || endOf(m) > now))
    .sort((a, b) => startOf(a) - startOf(b))
    .slice(0, count);
}

/** Splits hours into meetings that have started and those still to come. */
export function heldAndPlanned(meetings, now = new Date()) {
  const held = meetings.filter((m) => startOf(m) <= now);
  return { held: sumHours(held), planned: sumHours(meetings) - sumHours(held) };
}
