// What a report says, calculated from the person's own meetings.
import {
  NO_PROJECT, REPORT_PERIODS, between, byProject, byWeekday, dayKey, formatHours, hoursFor, inPeriod, isIn, rangeOf, startOf, sumHours, weekStart,
} from '../app/meetingTime.js';

const shortDay = (d) => d.toLocaleDateString([], { day: 'numeric', month: 'short' });
const percent = (part, whole) => `${Math.round((part / whole) * 100)}%`;

/** With a project chosen, only its meetings, each with the share of that project. */
export const ofProject = (meetings, project) => (project
  ? meetings.filter((m) => isIn(m, project)).map((m) => ({ ...m, hours: hoursFor(m, project), split: [{ project, pct: 100 }] }))
  : meetings);

/** "1 – 31 December 2026" */
export function datesOf(period, now = new Date()) {
  const range = rangeOf(period, now);
  if (!range) return 'since the first meeting';
  const last = new Date(range.to.getFullYear(), range.to.getMonth(), range.to.getDate() - 1);
  return new Intl.DateTimeFormat([], { day: 'numeric', month: 'long', year: 'numeric' }).formatRange(range.from, last);
}

/** The equally long period before, and what it is called. */
function periodBefore(period, { from }) {
  if (period === 'month' || period === 'last-month') return { from: new Date(from.getFullYear(), from.getMonth() - 1, 1), to: from, name: 'the month before' };
  const { weeks } = REPORT_PERIODS.find((p) => p.id === period);
  return { from: weekStart(from, -weeks), to: from, name: weeks === 1 ? 'the week before' : `the ${weeks} weeks before` };
}

function comparison(meetings, period, now) {
  const range = rangeOf(period, now);
  if (!range) return null;
  const { name, ...before } = periodBefore(period, range);
  const running = now < range.to;
  // A month that is half over is compared with the same half of the month before.
  const until = running ? new Date(Math.min(before.from.getTime() + (now - range.from), before.to.getTime())) : before.to;
  const is = sumHours(between(meetings, { from: range.from, to: running ? now : range.to }));
  const was = sumHours(between(meetings, { from: before.from, to: until }));
  if (!is && !was) return null;
  const by = is - was;
  const than = running ? `at the same point of ${name}` : `in ${name}`;
  const start = running ? `Held so far: ${formatHours(is)}, ` : 'That is ';
  if (was < 0.05) return `${running ? `Held so far: ${formatHours(is)}. ` : ''}${than[0].toUpperCase()}${than.slice(1)} there were none.`;
  if (Math.abs(by) < 0.05) return `${start}as much as ${than}.`;
  return `${start}${formatHours(Math.abs(by))} ${by > 0 ? 'more' : 'less'} than ${than} (${formatHours(was)}).`;
}

/** The report in a few sentences. `meetings` are all of them, those of other periods too. */
export function summaryOf(meetings, period, project, now = new Date()) {
  const own = ofProject(meetings, project);
  const list = inPeriod(own, period, now);
  if (!list.length) return [];
  const total = sumHours(list);
  const planned = sumHours(list.filter((m) => startOf(m) > now));
  const lines = [`${list.length.toLocaleString()} ${list.length === 1 ? 'meeting' : 'meetings'} with ${formatHours(total)} of working time${planned > 0 ? `, ${formatHours(planned)} of it still planned` : ''}.`];

  const compared = comparison(own, period, now);
  if (compared) lines.push(compared);

  if (!project && total > 0) {
    const projects = byProject(list);
    const [most, next] = projects.filter((p) => p.name !== NO_PROJECT);
    if (most?.hours > 0 && most.hours !== next?.hours) lines.push(`Most of it went to ${most.name}: ${formatHours(most.hours)}, ${percent(most.hours, total)}.`);
    const without = projects.find((p) => p.name === NO_PROJECT)?.hours;
    if (without > 0) lines.push(`${formatHours(without)} (${percent(without, total)}) have no project.`);
  }
  const [day, second] = byWeekday(list).sort((a, b) => b.hours - a.hours);
  if (day.hours > second.hours && second.hours > 0) lines.push(`${day.name} was the busiest weekday, with ${formatHours(day.hours)}.`);
  return lines;
}

/** Hours over time in at most about 24 steps: weeks, months or years. */
export function overTime(list, period, now = new Date()) {
  const dates = list.map(startOf).filter(Boolean);
  const range = rangeOf(period, now) || (dates.length && {
    from: new Date(Math.min(...dates)), to: new Date(Math.max(...dates) + 1),
  });
  if (!range) return null;
  const { from, to } = range;
  const days = (to - from) / 86_400_000;
  const unit = days <= 120 ? 'week' : days <= 730 ? 'month' : 'year';
  const next = {
    week: (d) => weekStart(d, 1),
    month: (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1),
    year: (d) => new Date(d.getFullYear() + 1, 0, 1),
  }[unit];
  const items = [];
  for (let start = from; start < to; start = next(start)) {
    const hours = sumHours(between(list, { from: start, to: new Date(Math.min(next(start), to)) }));
    const [label, name] = {
      week: [shortDay(start), `From ${shortDay(start)}`],
      month: [start.toLocaleDateString([], { month: 'short' }), start.toLocaleDateString([], { month: 'long', year: 'numeric' })],
      year: [String(start.getFullYear()), String(start.getFullYear())],
    }[unit];
    items.push({ key: dayKey(start), label, name, value: hours, text: formatHours(hours) });
  }
  return { unit, items };
}
