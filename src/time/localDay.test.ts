// A zone with daylight-saving time, so the 23- and 25-hour days are real. Node reads TZ when it
// changes, before any Date below is built.
process.env.TZ = 'America/New_York';

import { localDayKey, msUntilNextLocalDay } from './localDay';

const HOUR = 3_600_000;

describe('msUntilNextLocalDay', () => {
  it('counts to the next local midnight on an ordinary day', () => {
    expect(msUntilNextLocalDay(new Date(2026, 5, 10, 22, 30).getTime())).toBe(1.5 * HOUR);
  });

  it('is a full day exactly at midnight', () => {
    expect(msUntilNextLocalDay(new Date(2026, 5, 10).getTime())).toBe(24 * HOUR);
  });

  it('counts 23 hours across the spring-forward day', () => {
    // 2026-03-08: clocks jump from 02:00 to 03:00 in New York.
    expect(new Date(2026, 2, 8, 12).getTimezoneOffset()).not.toBe(new Date(2026, 2, 7, 12).getTimezoneOffset());
    expect(msUntilNextLocalDay(new Date(2026, 2, 8).getTime())).toBe(23 * HOUR);
  });

  it('counts 25 hours across the fall-back day', () => {
    // 2026-11-01: clocks go back from 02:00 to 01:00.
    expect(msUntilNextLocalDay(new Date(2026, 10, 1).getTime())).toBe(25 * HOUR);
  });
});

describe('localDayKey', () => {
  it('names the local calendar day, not the UTC one', () => {
    // 23:30 in New York is already the next day in UTC.
    expect(localDayKey(new Date(2026, 5, 10, 23, 30).getTime())).toBe('2026-06-10');
    expect(localDayKey(new Date(2026, 0, 1, 0, 0).getTime())).toBe('2026-01-01');
  });

  it('turns at local midnight', () => {
    const midnight = new Date(2026, 2, 9).getTime();
    expect(localDayKey(midnight - 1)).toBe('2026-03-08');
    expect(localDayKey(midnight)).toBe('2026-03-09');
  });
});
