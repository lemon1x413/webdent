'use client';

import { Check, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { clinicToday } from '@/lib/clinic-time';
import styles from '../page.module.css';
import type { Staff } from '../staff/staff';
import { PatientPicker } from './PatientPicker';
import { type AppointmentType, SlotPicker, freshSlots, useSlots } from './slots';

/** Figma «Admin create appointment» (UC-05): the time is picked from the doctor's free slots. */
export function AppointmentForm(props: { date?: string; doctorId?: string }) {
  const router = useRouter();
  const today = clinicToday();
  const [date, setDate] = useState(props.date && props.date >= today ? props.date : today);
  const [doctorId, setDoctorId] = useState(props.doctorId ?? '');
  const [typeId, setTypeId] = useState('');
  const [start, setStart] = useState('');
  const [patientId, setPatientId] = useState('');
  const [doctors, setDoctors] = useState<Staff[]>([]);
  const [types, setTypes] = useState<AppointmentType[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { slots, setSlots, error: slotsError } = useSlots(doctorId, typeId, date);

  useEffect(() => {
    api<Staff[]>('/staff?role=DOCTOR').then(setDoctors, (e: ApiError) => setError(e.message));
    api<AppointmentType[]>('/appointment-types').then(
      (all) => setTypes(all.filter((t) => !t.hidden)),
      (e: ApiError) => setError(e.message),
    );
  }, []);

  // A slot of another day, doctor or type means nothing here.
  useEffect(() => setStart(''), [doctorId, typeId, date]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!start) return setError('Оберіть вільний час.');
    if (!patientId) return setError('Оберіть пацієнта.');
    const note = (
      new FormData(event.currentTarget as HTMLFormElement).get('note') as string
    ).trim();
    setBusy(true);
    setError('');
    try {
      await api('/appointments', {
        body: { doctorId, typeId, date, start, patientId, note: note || undefined },
      });
      router.push(`/schedule?date=${date}&view=day`);
    } catch (e) {
      const err = e as ApiError;
      const fresh = freshSlots(err);
      if (fresh) {
        setSlots(fresh);
        setStart('');
      }
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Розклад</h1>
      <form onSubmit={submit}>
        <div className={`card ${styles.toolbar}`}>
          <Link className={styles.back} href={`/schedule?date=${date}`}>
            <ChevronLeft size={18} aria-hidden />
            Новий запис
          </Link>
          <button className="primary" disabled={busy}>
            <Check size={18} aria-hidden />
            Записати
          </button>
        </div>
        <div className={`card ${styles.form}`}>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <PatientPicker onChange={setPatientId} />
          <label>
            Лікар
            <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
              <option value="">— оберіть лікаря —</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                  {d.specialization ? ` — ${d.specialization}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            Тип прийому
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)} required>
              <option value="">— оберіть тип —</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}, {t.durationMinutes} хв
                </option>
              ))}
            </select>
          </label>
          <label>
            Дата
            <input
              type="date"
              value={date}
              min={today}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
          <div>
            <p className={styles.hint}>
              {doctorId && typeId
                ? 'Вільний час'
                : 'Оберіть лікаря й тип прийому, щоб побачити вільний час.'}
            </p>
            {slotsError && <p className="error">{slotsError}</p>}
            <SlotPicker slots={slots} value={start} onChange={setStart} />
          </div>
          <label>
            Примітка
            <textarea name="note" maxLength={1000} rows={2} />
          </label>
        </div>
      </form>
    </>
  );
}
