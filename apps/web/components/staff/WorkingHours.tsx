'use client';

import { Check } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import styles from './staff.module.css';

/** What GET/PUT /api/staff/:id/schedule use: 1 = Monday … 7 = Sunday, one interval a day. */
type WorkingDay = { weekday: number; start: string; end: string };

const WEEKDAYS = ['Понеділок', 'Вівторок', 'Середа', 'Четвер', "П'ятниця", 'Субота', 'Неділя'];

/** FR-8: a doctor's weekly hours, the base of the free booking slots. Missing days are days off. */
export function WorkingHours({ doctorId }: { doctorId: string }) {
  const [days, setDays] = useState<WorkingDay[] | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<WorkingDay[]>(`/staff/${doctorId}/schedule`).then(setDays, (e: ApiError) =>
      setError(e.message),
    );
  }, [doctorId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const week = WEEKDAYS.flatMap((_, i) => {
      const weekday = i + 1;
      if (!form.get(`on-${weekday}`)) return [];
      return [
        {
          weekday,
          start: String(form.get(`start-${weekday}`)),
          end: String(form.get(`end-${weekday}`)),
        },
      ];
    });
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      setDays(
        await api<WorkingDay[]>(`/staff/${doctorId}/schedule`, {
          method: 'PUT',
          body: { days: week },
        }),
      );
      setSaved(true);
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }

  if (!days) return error ? <p className="error">{error}</p> : null;

  return (
    // key: after a save the inputs start again from what the server stored.
    <form key={JSON.stringify(days)} className={`card ${styles.hours}`} onSubmit={submit}>
      <div className={styles.hoursHead}>
        <h2>Графік роботи</h2>
        <button disabled={busy}>
          <Check size={18} aria-hidden />
          Зберегти графік
        </button>
      </div>
      {WEEKDAYS.map((name, i) => {
        const day = days.find((d) => d.weekday === i + 1);
        return <Day key={name} weekday={i + 1} name={name} day={day} />;
      })}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          Графік збережено.
        </p>
      )}
    </form>
  );
}

function Day({ weekday, name, day }: { weekday: number; name: string; day?: WorkingDay }) {
  const [on, setOn] = useState(!!day);
  return (
    <div className={styles.day}>
      <label className={styles.dayName}>
        <input
          type="checkbox"
          name={`on-${weekday}`}
          checked={on}
          onChange={(e) => setOn(e.target.checked)}
        />
        {name}
      </label>
      {on ? (
        <span className={styles.dayTimes}>
          {/* step 900 s: the 15-minute grid of the booking slots */}
          <input
            type="time"
            name={`start-${weekday}`}
            defaultValue={day?.start ?? '09:00'}
            step={900}
            required
            aria-label={`${name}, початок`}
          />
          —
          <input
            type="time"
            name={`end-${weekday}`}
            defaultValue={day?.end ?? '18:00'}
            step={900}
            required
            aria-label={`${name}, кінець`}
          />
        </span>
      ) : (
        <span className={styles.dayOff}>Вихідний</span>
      )}
    </div>
  );
}
