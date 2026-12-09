'use client';

import { Check, ChevronLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { STAFF_BASE, type Staff, type StaffRole } from './staff';
import styles from '../page.module.css';
import { WorkingHours } from './WorkingHours';

const PHONE_INPUT = String.raw`\+?[\d \(\)\-]{10,20}`;

export function StaffForm({ role, id }: { role: StaffRole; id?: string }) {
  const t = useTranslations('staff');
  const tc = useTranslations('common');
  const tp = useTranslations(`staff.${role}`);
  const base = STAFF_BASE[role];
  const router = useRouter();
  const [person, setPerson] = useState<Staff | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    // There is no GET /staff/:id; the list of one role is short.
    api<Staff[]>(`/staff?role=${role}`).then(
      (all) => {
        const found = all.find((s) => s.id === id);
        if (found) setPerson(found);
        else setError(tc('notFound'));
      },
      (e: ApiError) => setError(e.message),
    );
  }, [id, role, tc]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const body = {
      fullName: form.fullName,
      email: form.email,
      // An empty phone is not sent: the API keeps it optional but checks any value it gets.
      phone: form.phone.trim() || undefined,
      // On edit an empty password means «keep the old one».
      password: form.password || undefined,
      // Sent even when empty: that is how a specialization is cleared.
      specialization: role === 'DOCTOR' ? form.specialization : undefined,
    };
    setBusy(true);
    setError('');
    try {
      if (id) {
        await api(`/staff/${id}`, { method: 'PATCH', body });
        router.push(base);
      } else {
        const created = await api<Staff>('/staff', { body: { ...body, role } });
        // A new doctor has no working hours yet, and without them nobody can book this doctor.
        router.push(role === 'DOCTOR' ? `${base}/${created.id}` : base);
      }
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!person || !window.confirm(t('confirmRemove', { one: tp('one'), name: person.fullName })))
      return;
    setBusy(true);
    setError('');
    try {
      await api(`/staff/${person.id}`, { method: 'DELETE' });
      router.push(base);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  const title = id ? (person?.fullName ?? '') : tp('add');
  if (id && !person && !error) return null;

  return (
    <>
      <h1>{tp('title')}</h1>
      <form onSubmit={submit}>
        <div className={`card ${styles.toolbar}`}>
          <Link className={styles.back} href={base}>
            <ChevronLeft size={18} aria-hidden />
            {title}
          </Link>
          <button className="primary" disabled={busy || (!!id && !person)}>
            <Check size={18} aria-hidden />
            {id ? tc('saveChanges') : tc('add')}
          </button>
        </div>
        <div className={`card ${styles.form}`}>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {(!id || person) && (
            <>
              <label>
                {tc('fullName')}
                <input name="fullName" defaultValue={person?.fullName} maxLength={200} required />
              </label>
              {role === 'DOCTOR' && (
                <label>
                  {tc('specialization')}
                  <input
                    name="specialization"
                    defaultValue={person?.specialization ?? ''}
                    maxLength={100}
                    placeholder={t('specializationPlaceholder')}
                  />
                </label>
              )}
              <label>
                {tc('phone')}
                <input
                  name="phone"
                  type="tel"
                  defaultValue={person?.phone ?? ''}
                  placeholder="050 123 45 67"
                  // Rough check so the browser names the field; the API checks the digit count.
                  pattern={PHONE_INPUT}
                  title={tc('phoneTitle')}
                />
              </label>
              <label>
                {tc('email')}
                <input
                  name="email"
                  type="email"
                  defaultValue={person?.email}
                  maxLength={254}
                  required
                />
              </label>
              <label>
                {id ? t('newPassword') : t('password')}
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required={!id}
                />
                <span className={styles.hint}>{id ? t('newPasswordHint') : t('passwordHint')}</span>
              </label>
              {person && (
                <button
                  type="button"
                  className={`danger ${styles.remove}`}
                  onClick={remove}
                  disabled={busy}
                >
                  <Trash2 size={16} aria-hidden />
                  {t('remove', { one: tp('one') })}
                </button>
              )}
            </>
          )}
        </div>
      </form>
      {role === 'DOCTOR' && person && <WorkingHours doctorId={person.id} />}
    </>
  );
}
