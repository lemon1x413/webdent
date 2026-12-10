'use client';

import { Download, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useUser } from '@/lib/session';
import styles from '../page.module.css';
import { AppointmentTypes } from './AppointmentTypes';

export function Settings() {
  const t = useTranslations('settings');
  const ta = useTranslations('auth');
  const { clinicName } = useUser();
  const [deleteAfter, setDeleteAfter] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const result = await api<{ deleteAfter: string }>('/clinic/deletion', { body: form });
      // The API has already ended the session: only this notice is left to show.
      setDeleteAfter(result.deleteAfter);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  if (deleteAfter)
    return (
      <>
        <h1>{t('title')}</h1>
        <div className={`card ${styles.form}`}>
          <p role="status">{t('scheduled', { date: formatDate(deleteAfter) })}</p>
          <Link className={`button ${styles.remove}`} href="/login">
            {ta('toLogin')}
          </Link>
        </div>
      </>
    );

  return (
    <>
      <h1>{t('title')}</h1>
      <AppointmentTypes />
      <section className={`card ${styles.form} ${styles.section}`}>
        <h2 className={styles.sectionTitle}>{t('export')}</h2>
        <p>{t('exportText')}</p>
        {/* A plain link: the browser downloads the file with the session cookie. */}
        <a className={`button ${styles.remove}`} href="/api/clinic/export" download>
          <Download size={16} aria-hidden />
          {t('download')}
        </a>
      </section>
      <form className={`card ${styles.form} ${styles.section}`} onSubmit={remove}>
        <h2 className={styles.sectionTitle}>{t('deletion')}</h2>
        <p>{t('deletionText')}</p>
        <label>
          {t('clinicName')}
          <input name="clinicName" maxLength={200} autoComplete="off" required />
          <span className={styles.hint}>{t('typeName', { name: clinicName })}</span>
        </label>
        <label>
          {t('password')}
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className={`danger ${styles.remove}`} disabled={busy}>
          <Trash2 size={16} aria-hidden />
          {t('remove')}
        </button>
      </form>
    </>
  );
}
