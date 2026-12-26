import type { Note } from '../types/models';

/** A ready-made choice in the reminder picker. */
export interface ReminderPreset {
  label: string;
  date: Date;
}

/** `days` after `from`, at this hour (local time, so daylight saving changes don't shift it). */
function dayAt(from: Date, days: number, hour: number): Date {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + days, hour);
}

const MONDAY = 1;

/**
 * Later today (6 PM, or 9 PM from 5 PM on; not offered after 8 PM), tomorrow 8 AM and next
 * week's Monday 8 AM.
 */
export function reminderPresets(now: Date): ReminderPreset[] {
  const hour = now.getHours();
  // On a Sunday, the Monday after tomorrow's: "Tomorrow" already covers that one.
  const toMonday = (MONDAY - now.getDay() + 7) % 7 || 7;
  return [
    ...(hour < 20 ? [{ label: 'Later today', date: dayAt(now, 0, hour < 17 ? 18 : 21) }] : []),
    { label: 'Tomorrow', date: dayAt(now, 1, 8) },
    { label: 'Next week', date: dayAt(now, toMonday === 1 ? 8 : toMonday, 8) },
  ];
}

/** "Today, 6:00 PM", "Tomorrow, 8:00 AM", "Mon, Jan 4, 8:00 AM"; with the year if not this one. */
export function formatReminder(
  when: string | Date,
  now: Date = new Date(),
  locale?: string,
): string {
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return '';
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date);
  const days = Math.round((dayAt(date, 0, 0).getTime() - dayAt(now, 0, 0).getTime()) / 86_400_000);
  const names: Record<number, string> = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' };
  const day =
    names[days] ??
    new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
    }).format(date);
  return `${day}, ${time}`;
}

/** The value of an <input type="datetime-local">: local time, to the minute. */
export function toLocalInput(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The reminders page's order, like the API's: upcoming soonest first, then past latest first. */
export function sortByReminder(notes: readonly Note[], now: Date = new Date()): Note[] {
  const at = (note: Note): number => (note.reminderAt ? Date.parse(note.reminderAt) : 0);
  const isPast = (note: Note): boolean => at(note) < now.getTime();
  return [...notes].sort((a, b) => {
    if (isPast(a) !== isPast(b)) return isPast(a) ? 1 : -1;
    return isPast(a) ? at(b) - at(a) : at(a) - at(b);
  });
}
