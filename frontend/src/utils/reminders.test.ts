import { buildNote } from '../test-utils/renderApp';
import { formatReminder, reminderPresets, sortByReminder, toLocalInput } from './reminders';

/** Local times: presets and texts follow the user's clock. Jan 5, 2027 is a Tuesday. */
const at = (day: number, hour: number, minute = 0): Date => new Date(2027, 0, day, hour, minute);
const presets = (now: Date): [string, Date][] =>
  reminderPresets(now).map(({ label, date }) => [label, date]);

describe('reminders', () => {
  it('offers later today, tomorrow and next Monday', () => {
    expect(presets(at(5, 10))).toEqual([
      ['Later today', at(5, 18)],
      ['Tomorrow', at(6, 8)],
      ['Next week', at(11, 8)],
    ]);
    expect(presets(at(5, 17))[0]).toEqual(['Later today', at(5, 21)]);
    expect(presets(at(5, 20)).map(([label]) => label)).toEqual(['Tomorrow', 'Next week']);
  });

  it('"Next week" is a week away on a Monday, and not tomorrow on a Sunday', () => {
    expect(presets(at(11, 9))[2]).toEqual(['Next week', at(18, 8)]);
    expect(presets(at(10, 9))[2]).toEqual(['Next week', at(18, 8)]);
  });

  it('formats days near today by name, and adds the year when it differs', () => {
    const now = at(5, 10);
    const text = (date: Date): string => formatReminder(date, now, 'en-US').replace(/\u202f/g, ' ');
    expect(text(at(5, 18))).toBe('Today, 6:00 PM');
    expect(text(at(6, 8))).toBe('Tomorrow, 8:00 AM');
    expect(text(at(4, 23, 30))).toBe('Yesterday, 11:30 PM');
    expect(text(at(11, 8))).toBe('Mon, Jan 11, 8:00 AM');
    expect(text(new Date(2028, 1, 1, 8))).toBe('Tue, Feb 1, 2028, 8:00 AM');
    expect(formatReminder('nonsense', now)).toBe('');
  });

  it('writes a local time for the date field', () => {
    expect(toLocalInput(at(5, 8, 5))).toBe('2027-01-05T08:05');
  });

  it('sorts upcoming reminders soonest first, then past ones latest first', () => {
    const note = (title: string, date: Date): ReturnType<typeof buildNote> =>
      buildNote({ title, reminderAt: date.toISOString() });
    const list = [
      note('old', at(1, 8)),
      note('later', at(9, 8)),
      note('recent', at(4, 8)),
      note('soon', at(6, 8)),
    ];
    expect(sortByReminder(list, at(5, 10)).map((n) => n.title)).toEqual([
      'soon',
      'later',
      'recent',
      'old',
    ]);
  });
});
