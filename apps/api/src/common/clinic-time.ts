/** Step of the booking grid: working hours, type durations and slot starts are multiples of it. */
export const SLOT_MINUTES = 15;

/** "HH:MM" from 00:00 to 24:00. */
export const TIME_PATTERN = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

export const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** shortcut: one time zone for every clinic; add Clinic.timeZone when a clinic outside Ukraine signs up. */
export const CLINIC_TIME_ZONE = 'Europe/Kyiv';

const offsetFormat = new Intl.DateTimeFormat('en', {
  timeZone: CLINIC_TIME_ZONE,
  timeZoneName: 'longOffset',
});

/** Minutes the clinic clock is ahead of UTC at the instant `ms`, e.g. 120 in winter, 180 in summer. */
function offsetMinutes(ms: number) {
  const name = offsetFormat.formatToParts(ms).find((p) => p.type === 'timeZoneName')!.value;
  const m = /([+-])(\d\d):(\d\d)/.exec(name); // "GMT+03:00"; plain "GMT" means 0
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** The instant when the clinic clock shows `date` (YYYY-MM-DD) plus `minutes` after midnight. */
export function clinicTime(date: string, minutes = 0): Date {
  const wall = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  // The second pass corrects the guess when a DST switch lies between it and the answer.
  const guess = wall - offsetMinutes(wall) * 60_000;
  return new Date(wall - offsetMinutes(guess) * 60_000);
}

/** `date` (YYYY-MM-DD) moved by `days` calendar days. */
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** ISO weekday of `date`: 1 is Monday, 7 is Sunday, as in DoctorSchedule.weekday. */
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TIME_ZONE });

/** Today's date (YYYY-MM-DD) on the clinic clock, which runs up to 3 hours ahead of UTC. */
export const clinicToday = (now = new Date()) => dayFormat.format(now);
