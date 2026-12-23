import { localDay } from './localDay.js';

export const UNASSIGNED = 'Unassigned';

/** Dollars, with cents only when there are some: $75, $202.88. */
export const money = (value) => {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;
};

export const duration = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return [hours && `${hours}h`, (rest || !hours) && `${rest}m`].filter(Boolean).join(' ');
};

/** A saved meeting as the pages use it. The cost is the server's: pages show or
    add it up, but never work it out again. */
export function toMeeting(row) {
  const start = row.start_time ? new Date(row.start_time) : null;
  const minutes = row.duration_minutes || 0;
  const confidence = Number(row.ai_confidence) || 0;
  return {
    id: row.id,
    title: row.title,
    start_time: row.start_time || null,
    day: start && localDay(start),
    time: start ? start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
    isPlanned: Boolean(start && start > new Date()),
    minutes,
    duration: duration(minutes),
    attendees: row.attendees || [],
    attendeeCount: row.rate_details?.people?.length || row.attendees?.length || 1,
    rates: row.rate_details || null,
    cost: Number(row.cost) || 0,
    project: row.ai_project || UNASSIGNED,
    projectCosts: row.project_costs || [],
    confidence: Math.round(confidence <= 1 ? confidence * 100 : confidence), // old rows use 0 to 1
    taggedBy: row.tagged_by || null,
    status: row.requires_human_review ? 'needs_review' : 'approved',
    isFromCalendar: Boolean(row.calendar_event_id),
  };
}

/** Meetings that have started this month: what "spent this month" means everywhere. */
export function spentThisMonth(meetings, now = new Date()) {
  const month = localDay(now).slice(0, 7);
  return meetings.filter((meeting) => meeting.day?.startsWith(month) && new Date(meeting.start_time) <= now);
}

/** Total cost per project, most expensive first, with split meetings shared out. */
export function costPerProject(meetings) {
  const totals = new Map();
  for (const { projectCosts } of meetings) {
    for (const { project, cost } of projectCosts) totals.set(project, (totals.get(project) || 0) + cost);
  }
  return [...totals].map(([name, cost]) => ({ name, cost: Math.round(cost * 100) / 100 })).sort((a, b) => b.cost - a.cost);
}
