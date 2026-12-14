import { formatFullDate, formatNoteDate } from './formatDate';

describe('formatNoteDate', () => {
  const now = new Date(2026, 11, 14, 18, 0); // 14 Dec 2026, 18:00 local time

  it('shows the time for today', () => {
    expect(formatNoteDate(new Date(2026, 11, 14, 9, 5).toISOString(), now, 'en-US')).toBe(
      '9:05 AM',
    );
  });

  it('says Yesterday for the day before', () => {
    expect(formatNoteDate(new Date(2026, 11, 13, 23, 0).toISOString(), now, 'en-US')).toBe(
      'Yesterday',
    );
  });

  it('shows month and day this year, and the year for older dates', () => {
    expect(formatNoteDate(new Date(2026, 2, 3).toISOString(), now, 'en-US')).toBe('Mar 3');
    expect(formatNoteDate(new Date(2025, 2, 3).toISOString(), now, 'en-US')).toBe('Mar 3, 2025');
  });

  it('returns an empty string for an invalid date', () => {
    expect(formatNoteDate('not a date', now)).toBe('');
    expect(formatFullDate('not a date')).toBe('');
  });

  it('formatFullDate includes the date and time', () => {
    expect(formatFullDate(new Date(2026, 11, 14, 9, 5).toISOString(), 'en-US')).toMatch(
      /Dec 14, 2026.*9:05/,
    );
  });
});
