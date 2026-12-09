/** Calendar days on the clinic clock (Kyiv), as in apps/api/src/common/clinic-time.ts. */
const ZONE = 'Europe/Kyiv';

/** `day` (YYYY-MM-DD) moved by `days` calendar days. */
export const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** ISO weekday: 1 is Monday, 7 is Sunday. */
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE });
const clockFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const clinicToday = () => dayFormat.format(new Date());

/** The clinic day of an instant and its minutes after the clinic's midnight. */
export function clinicClock(iso: string) {
  const at = new Date(iso);
  const [h, m] = clockFormat.format(at).split(':').map(Number);
  return { day: dayFormat.format(at), minutes: h * 60 + m };
}

/** `day` if it is a real YYYY-MM-DD calendar day (not 2026-13-45 or 2026-02-30), else undefined. */
export function realDay(day: string | undefined) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const time = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(day) ? day : undefined;
}
