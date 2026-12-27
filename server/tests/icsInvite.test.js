const { buildInterviewIcs } = require('../utils/icsInvite');

describe('Calendar files of interviews', () => {
  test('buildInterviewIcs generates valid RFC 5545 VCALENDAR invite', () => {
    const icsText = buildInterviewIcs({
      title: 'Technical Interview: Ava Thompson',
      description: 'Join room: https://meet.google.com/abc-defg-hij',
      location: 'https://meet.google.com/abc-defg-hij',
      startDate: '2026-12-01T15:00:00Z',
      durationMinutes: 45,
      organizerEmail: 'hr@ledgerai.co',
      attendeeEmail: 'ava@example.com',
      attendeeName: 'Ava Thompson',
    });

    expect(icsText).toContain('BEGIN:VCALENDAR');
    expect(icsText).toContain('BEGIN:VEVENT');
    expect(icsText).toContain('SUMMARY:Technical Interview: Ava Thompson');
    expect(icsText).toContain('ava@example.com');
    expect(icsText).toContain('END:VCALENDAR');
  });

  test('a cancelled one has the same name as the invitation, so calendars take it out', () => {
    const base = { uid: 'interview-1@ledgerai', startDate: '2026-12-01T15:00:00Z', attendeeEmail: 'ava@example.com' };
    expect(buildInterviewIcs(base)).toContain('UID:interview-1@ledgerai');
    const gone = buildInterviewIcs({ ...base, cancelled: true });
    for (const part of ['UID:interview-1@ledgerai', 'METHOD:CANCEL', 'STATUS:CANCELLED', 'SEQUENCE:1']) expect(gone).toContain(part);
  });
});
