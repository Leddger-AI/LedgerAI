const { createEvent } = require('ics');

/**
 * Builds an RFC 5545 .ics calendar invite string using the open-source `ics` package.
 */
function buildInterviewIcs({
  title,
  description,
  location,
  startDate,
  durationMinutes = 45,
  organizerEmail,
  attendeeEmail,
  attendeeName,
  uid,
  cancelled = false,
}) {
  const d = new Date(startDate);
  const start = [
    d.getUTCFullYear(),
    d.getUTCMonth() + 1,
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
  ];

  const event = {
    start,
    startInputType: 'utc',
    duration: { minutes: Number(durationMinutes) || 45 },
    title: title || 'LedgerAI Interview',
    description: description || '',
    location: location || '',
    url: location || undefined,
    // The same name in both files: a calendar finds the invitation again and takes it out.
    ...(uid && { uid }),
    ...(cancelled && { method: 'CANCEL', sequence: 1 }),
    status: cancelled ? 'CANCELLED' : 'CONFIRMED',
    busyStatus: cancelled ? 'FREE' : 'BUSY',
    organizer: organizerEmail ? { name: 'LedgerAI', email: organizerEmail } : undefined,
    attendees: attendeeEmail
      ? [{ name: attendeeName || attendeeEmail, email: attendeeEmail, rsvp: true, partstat: 'NEEDS-ACTION', role: 'REQ-PARTICIPANT' }]
      : [],
  };

  const { error, value } = createEvent(event);
  if (error) throw error;
  return value;
}

module.exports = {
  buildInterviewIcs,
};
