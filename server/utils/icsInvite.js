const { randomBytes } = require('node:crypto');
const { createEvent } = require('ics');

/**
 * A Jitsi Meet room for one interview. Anyone with the address can walk in, so
 * its end cannot be guessed.
 */
function generateJitsiRoomUrl(candidateName = 'candidate') {
  const slug = String(candidateName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24) || 'interview';
  return `https://meet.jit.si/leddger-${slug}-${randomBytes(8).toString('hex')}`;
}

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
    status: 'CONFIRMED',
    busyStatus: 'BUSY',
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
  generateJitsiRoomUrl,
  buildInterviewIcs,
};
