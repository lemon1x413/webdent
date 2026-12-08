import { addDays, clinicTime, clinicToday, weekdayOf } from './clinic-time';

describe('clinicTime', () => {
  it('turns Kyiv wall-clock time into UTC in winter and summer', () => {
    expect(clinicTime('2026-12-10', 9 * 60).toISOString()).toBe('2026-12-10T07:00:00.000Z');
    expect(clinicTime('2026-07-10', 9 * 60).toISOString()).toBe('2026-07-10T06:00:00.000Z');
  });

  it('gives 23 hours to the spring DST day and 25 to the autumn one', () => {
    const hours = (date: string) =>
      (clinicTime(addDays(date, 1)).getTime() - clinicTime(date).getTime()) / 3_600_000;
    expect(hours('2026-03-29')).toBe(23);
    expect(hours('2026-10-25')).toBe(25);
    expect(clinicTime('2026-03-29', 10 * 60).toISOString()).toBe('2026-03-29T07:00:00.000Z');
    expect(clinicTime('2026-10-25', 10 * 60).toISOString()).toBe('2026-10-25T08:00:00.000Z');
  });
});

describe('addDays and weekdayOf', () => {
  it('cross month ends and count Monday as 1, Sunday as 7', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(weekdayOf('2026-12-07')).toBe(1);
    expect(weekdayOf('2026-12-13')).toBe(7);
  });
});

describe('clinicToday', () => {
  it('is already tomorrow in Kyiv late in the UTC evening', () => {
    expect(clinicToday(new Date('2026-12-08T22:30:00Z'))).toBe('2026-12-09');
    expect(clinicToday(new Date('2026-07-08T20:59:00Z'))).toBe('2026-07-08');
  });
});
