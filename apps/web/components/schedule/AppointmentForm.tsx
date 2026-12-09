'use client';

import { Check, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { clinicToday } from '@/lib/clinic-time';
import styles from '../page.module.css';
import type { Staff } from '../staff/staff';
import { PatientPicker } from './PatientPicker';
import { type AppointmentType, SlotPicker, freshSlots, useSlots } from './slots';

export function AppointmentForm(props: { date?: string; doctorId?: string }) {
  const t = useTranslations('schedule');
  const tc = useTranslations('common');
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
    if (!start) return setError(t('pickSlot'));
    if (!patientId) return setError(t('pickPatient'));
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
      <h1>{t('title')}</h1>
      <form onSubmit={submit}>
        <div className={`card ${styles.toolbar}`}>
          <Link className={styles.back} href={`/schedule?date=${date}`}>
            <ChevronLeft size={18} aria-hidden />
            {t('newAppointment')}
          </Link>
          <button className="primary" disabled={busy}>
            <Check size={18} aria-hidden />
            {t('book')}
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
            {tc('doctor')}
            <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
              <option value="">{t('chooseDoctor')}</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                  {d.specialization ? ` — ${d.specialization}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('type')}
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)} required>
              <option value="">{t('chooseType')}</option>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}, {tc('minutes', { count: type.durationMinutes })}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tc('date')}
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
              {doctorId && typeId ? t('freeTime') : t('chooseDoctorAndType')}
            </p>
            {slotsError && <p className="error">{slotsError}</p>}
            <SlotPicker slots={slots} value={start} onChange={setStart} />
          </div>
          <label>
            {tc('note')}
            <textarea name="note" maxLength={1000} rows={2} />
          </label>
        </div>
      </form>
    </>
  );
}
