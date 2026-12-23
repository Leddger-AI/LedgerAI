const { meetingHours, computePersonHours, currentBudgetMonth } = require('../utils/meetingCost');

describe('meetingHours', () => {
  test('converts minutes to hours', () => {
    expect(meetingHours({ duration_minutes: 90 })).toBe(1.5);
  });
  test('missing duration is zero', () => {
    expect(meetingHours({})).toBe(0);
  });
});

describe('computePersonHours', () => {
  test('hours × attendees', () => {
    expect(computePersonHours({ duration_minutes: 60, attendees: ['a', 'b'] })).toBe(2);
  });

  test('counts at least one attendee when the list is empty or missing', () => {
    expect(computePersonHours({ duration_minutes: 30, attendees: [] })).toBe(0.5);
    expect(computePersonHours({ duration_minutes: 30 })).toBe(0.5);
  });

  test('missing duration is zero', () => {
    expect(computePersonHours({ attendees: ['a'] })).toBe(0);
  });

  test('rounds to two decimals', () => {
    expect(computePersonHours({ duration_minutes: 7, attendees: ['a'] })).toBe(0.12);
  });
});

describe('currentBudgetMonth', () => {
  test('uses the UTC month, independent of server timezone', () => {
    // 11 Dec 2026 17:00 UTC (22:30 IST)
    const { monthStart, monthTag } = currentBudgetMonth(new Date('2026-12-11T17:00:00Z'));
    expect(monthStart).toBe('2026-12-01T00:00:00.000Z');
    expect(monthTag).toBe('2026-12');
  });

  test('ends at the start of next month (exclusive), across the year boundary', () => {
    const { monthEnd } = currentBudgetMonth(new Date('2026-12-15T10:00:00Z'));
    expect(monthEnd).toBe('2027-01-01T00:00:00.000Z');
  });

  test('first instant of a month stays in that month', () => {
    const { monthTag } = currentBudgetMonth(new Date('2026-12-01T00:00:00Z'));
    expect(monthTag).toBe('2026-12');
  });

  test('last instant of a month stays in that month', () => {
    const { monthTag } = currentBudgetMonth(new Date('2026-11-30T23:59:59Z'));
    expect(monthTag).toBe('2026-11');
  });
});
