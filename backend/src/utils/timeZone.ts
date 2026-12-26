const LOCAL_PATTERN = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2})?$/;

/** Whether this is an IANA time zone name the server knows ("Asia/Karachi"). */
export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** The time on a clock in that zone: "2027-01-05 08:00". */
export function toLocalTime(date: Date, timeZone: string): string {
  // Swedish writes dates this way.
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

/**
 * The moment a clock in that zone shows this time ("2027-01-05T08:00"). Null if it isn't a real
 * date and time. A time skipped when the clocks go forward becomes one an hour off.
 */
export function fromLocalTime(local: string, timeZone: string): Date | null {
  const match = LOCAL_PATTERN.exec(local.trim());
  if (!match) return null;
  const wanted = `${match[1]} ${match[2]}`;
  const asUtc = Date.parse(`${match[1]}T${match[2]}:00Z`);
  // "2027-02-31" parses as a date in March.
  if (Number.isNaN(asUtc) || toLocalTime(new Date(asUtc), 'UTC') !== wanted) return null;

  // How far the zone is ahead of UTC depends on the moment itself, so correct the guess twice.
  let moment = asUtc;
  for (let i = 0; i < 2; i++) {
    const shown = Date.parse(`${toLocalTime(new Date(moment), timeZone).replace(' ', 'T')}:00Z`);
    moment += asUtc - shown;
  }
  return new Date(moment);
}
