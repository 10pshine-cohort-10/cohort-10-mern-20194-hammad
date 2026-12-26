import { expect } from 'chai';
import { fromLocalTime, isTimeZone, toLocalTime } from '../../../src/utils/timeZone';

describe('time zones', () => {
  it('isTimeZone', () => {
    expect(isTimeZone('Asia/Karachi')).to.equal(true);
    expect(isTimeZone('Mars/Base')).to.equal(false);
  });

  it('converts both ways, also across daylight saving time', () => {
    const cases: [string, string, string][] = [
      ['2027-01-05T08:00', 'Asia/Karachi', '2027-01-05T03:00:00.000Z'],
      ['2027-01-05 08:00', 'America/New_York', '2027-01-05T13:00:00.000Z'],
      ['2027-07-05T08:00:00', 'America/New_York', '2027-07-05T12:00:00.000Z'],
      // The clocks went forward six hours earlier.
      ['2027-03-14T08:00', 'America/New_York', '2027-03-14T12:00:00.000Z'],
      ['2027-01-01T00:30', 'Pacific/Auckland', '2026-12-31T11:30:00.000Z'],
    ];
    for (const [local, zone, utc] of cases) {
      const date = fromLocalTime(local, zone);
      expect(date?.toISOString()).to.equal(utc);
      expect(toLocalTime(date ?? new Date(0), zone)).to.equal(local.replace('T', ' ').slice(0, 16));
    }
  });

  it('refuses what is not a date and time', () => {
    for (const text of ['tomorrow', '2027-02-31T08:00', '2027-01-05T25:00', '2027-01-05']) {
      expect(fromLocalTime(text, 'UTC')).to.equal(null);
    }
  });
});
