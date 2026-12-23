/**
 * Shared meeting-time and budget-month helpers so the meetings list,
 * time-budget overview, and budget alerts all agree on the same numbers.
 *
 * LedgerAI is free and open source and never deals in money: a meeting's
 * "cost" is the time it consumes, measured in person-hours
 * (meeting length × number of attendees).
 */

/** Meeting length in hours (e.g. 90 minutes → 1.5). */
function meetingHours(meeting) {
  const mins = Number(meeting?.duration_minutes) || 0;
  return Math.round((mins / 60) * 100) / 100;
}

/** Person-hours a meeting consumed: hours × attendees (minimum 1). */
function computePersonHours(meeting) {
  const mins = Number(meeting?.duration_minutes) || 0;
  const attendees = Array.isArray(meeting?.attendees) ? meeting.attendees.length : 0;
  return Math.round((mins / 60) * Math.max(attendees, 1) * 100) / 100;
}

/**
 * Current budget month in UTC. Using local time here made the month start
 * depend on the server's timezone (e.g. in IST, 1 Dec 00:00 local became
 * 30 Nov 18:30 UTC, labelling December as "2026-11").
 */
function currentBudgetMonth(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return {
    monthStart: start.toISOString(),
    // Exclusive upper bound, so meetings scheduled next month don't count now
    monthEnd: nextStart.toISOString(),
    monthTag: start.toISOString().slice(0, 7),
  };
}

module.exports = { meetingHours, computePersonHours, currentBudgetMonth };
