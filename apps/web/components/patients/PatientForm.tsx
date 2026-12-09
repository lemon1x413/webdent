'use client';

import { Check, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { useUser } from '@/lib/session';
import styles from '../page.module.css';
import type { Patient } from './patient';
import { PatientImages } from '../images/PatientImages';
import { VisitHistory } from './VisitHistory';

const PHONE_INPUT = String.raw`\+?[\d \(\)\-]{10,20}`;

/**
 * Figma «Admin add/edit patient» (UC-05) and the read-only card of «Doctor Patient» (UC-09):
 * creates when `id` is missing, edits otherwise. Doctors see the card without a save button.
 */
export function PatientForm({ id }: { id?: string }) {
  const t = useTranslations('patients');
  const tc = useTranslations('common');
  const router = useRouter();
  const canEdit = useUser().role !== 'DOCTOR';
  const [patient, setPatient] = useState<Patient | null>(null);
  const [error, setError] = useState('');
  /** UC-05: the card that already has this phone, offered instead of a duplicate. */
  const [duplicateId, setDuplicateId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (id) api<Patient>(`/patients/${id}`).then(setPatient, (e: ApiError) => setError(e.message));
  }, [id]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    // Empty optional fields: null clears them on edit; on create they are simply left out.
    const optional = (value: string) => value.trim() || (id ? null : undefined);
    const body = {
      fullName: form.fullName,
      phone: form.phone,
      email: optional(form.email),
      birthDate: optional(form.birthDate),
      notes: optional(form.notes),
    };
    setBusy(true);
    setError('');
    setDuplicateId('');
    try {
      const saved = id
        ? await api<Patient>(`/patients/${id}`, { method: 'PATCH', body })
        : await api<Patient>('/patients', { body });
      router.push(id ? '/patients' : `/patients/${saved.id}`);
    } catch (e) {
      const err = e as ApiError;
      const existing = (err.body as { patientId?: string } | null)?.patientId;
      if (err.status === 409 && existing && existing !== id) setDuplicateId(existing);
      else setError(err.message);
      setBusy(false);
    }
  }

  if (id && !patient) return error ? <p className="error">{error}</p> : null;

  return (
    <>
      <h1>{t('title')}</h1>
      <form onSubmit={submit}>
        <div className={`card ${styles.toolbar}`}>
          <Link className={styles.back} href="/patients">
            <ChevronLeft size={18} aria-hidden />
            {patient?.fullName ?? t('new')}
          </Link>
          {canEdit && (
            <button className="primary" disabled={busy}>
              <Check size={18} aria-hidden />
              {id ? tc('saveChanges') : tc('add')}
            </button>
          )}
        </div>
        {/* A disabled fieldset turns the card read-only for doctors in one place. */}
        <fieldset className={`card ${styles.form}`} disabled={!canEdit}>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {duplicateId && (
            <p className="error" role="alert">
              {t('duplicate')} <Link href={`/patients/${duplicateId}`}>{t('openCard')}</Link>
            </p>
          )}
          <label>
            {tc('fullName')}
            <input name="fullName" defaultValue={patient?.fullName} maxLength={200} required />
          </label>
          <label>
            {tc('phone')}
            <input
              name="phone"
              type="tel"
              defaultValue={patient?.phone}
              placeholder="050 123 45 67"
              pattern={PHONE_INPUT}
              title={tc('phoneTitle')}
              required
            />
          </label>
          <label>
            {tc('email')}
            <input name="email" type="email" defaultValue={patient?.email ?? ''} maxLength={254} />
          </label>
          <label>
            {t('birthDate')}
            <input
              name="birthDate"
              type="date"
              defaultValue={patient?.birthDate?.slice(0, 10) ?? ''}
            />
          </label>
          <label>
            {t('notes')}
            <textarea name="notes" defaultValue={patient?.notes ?? ''} maxLength={2000} rows={3} />
            <span className={styles.hint}>{t('notesHint')}</span>
          </label>
        </fieldset>
      </form>
      {patient && <VisitHistory patientId={patient.id} />}
      {patient && <PatientImages patientId={patient.id} />}
    </>
  );
}
