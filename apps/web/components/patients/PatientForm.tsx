'use client';

import { Check, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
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
      <h1>Пацієнти</h1>
      <form onSubmit={submit}>
        <div className={`card ${styles.toolbar}`}>
          <Link className={styles.back} href="/patients">
            <ChevronLeft size={18} aria-hidden />
            {patient?.fullName ?? 'Новий пацієнт'}
          </Link>
          {canEdit && (
            <button className="primary" disabled={busy}>
              <Check size={18} aria-hidden />
              {id ? 'Зберегти зміни' : 'Додати'}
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
              Пацієнт з цим номером телефону вже є.{' '}
              <Link href={`/patients/${duplicateId}`}>Відкрити його картку</Link>
            </p>
          )}
          <label>
            ПІБ
            <input name="fullName" defaultValue={patient?.fullName} maxLength={200} required />
          </label>
          <label>
            Телефон
            <input
              name="phone"
              type="tel"
              defaultValue={patient?.phone}
              placeholder="050 123 45 67"
              pattern={PHONE_INPUT}
              title="Номер з 10–15 цифр, наприклад 050 123 45 67"
              required
            />
          </label>
          <label>
            Електронна пошта
            <input name="email" type="email" defaultValue={patient?.email ?? ''} maxLength={254} />
          </label>
          <label>
            Дата народження
            <input
              name="birthDate"
              type="date"
              defaultValue={patient?.birthDate?.slice(0, 10) ?? ''}
            />
          </label>
          <label>
            Нотатки
            <textarea name="notes" defaultValue={patient?.notes ?? ''} maxLength={2000} rows={3} />
            <span className={styles.hint}>Алергії, побажання, інше важливе для прийому.</span>
          </label>
        </fieldset>
      </form>
      {patient && <VisitHistory patientId={patient.id} />}
      {patient && <PatientImages patientId={patient.id} />}
    </>
  );
}
