'use client';

import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import styles from './schedule.module.css';

/** What GET /api/appointment-types returns. */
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
  if (!props.slots) return null;
  if (!props.slots.length) {
    return (
      <p className={styles.noSlots}>
        Вільного часу немає: цього дня лікар не працює за графіком або все зайнято. Оберіть інший
        день чи лікаря.
      </p>
    );
  }
  return (
    <div className={styles.slots} role="group" aria-label="Вільний час">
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
