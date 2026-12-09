'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import styles from './schedule.module.css';

export type AppointmentType = {
  id: string;
  name: string;
  durationMinutes: number;
  hidden: boolean;
};

/** Free starts ("HH:MM") of a doctor's day for a visit type; empty until all three are chosen. */
export function useSlots(doctorId: string, typeId: string, date: string) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setSlots(null);
    setError('');
    if (!doctorId || !typeId || !date) return;
    const query = new URLSearchParams({ doctorId, typeId, date });
    api<{ slots: string[] }>(`/appointments/slots?${query}`).then(
      (res) => setSlots(res.slots),
      (e: ApiError) => setError(e.message),
    );
  }, [doctorId, typeId, date]);
  return { slots, setSlots, error };
}

/** The free starts as buttons; a 409 on save hands fresh ones back through `slots`. */
export function SlotPicker(props: {
  slots: string[] | null;
  value: string;
  onChange: (start: string) => void;
}) {
  const t = useTranslations('schedule');
  if (!props.slots) return null;
  if (!props.slots.length) {
    return <p className={styles.noSlots}>{t('noSlots')}</p>;
  }
  return (
    <div className={styles.slots} role="group" aria-label={t('freeTime')}>
      {props.slots.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={s === props.value}
          onClick={() => props.onChange(s)}
        >
          {s}
        </button>
      ))}
    </div>
  );
}

/** A 409 from booking or moving carries the slots that are still free (ПЗ 3.2). */
export function freshSlots(e: ApiError) {
  return e.status === 409 ? (e.body as { slots?: string[] } | null)?.slots : undefined;
}
