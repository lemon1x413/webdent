'use client';

import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import styles from '@/components/page.module.css';
import { ApiError, api } from '@/lib/api';

/** FR-4: any signed-in user changes their own password; the API ends their other sessions. */
export default function PasswordPage() {
  const t = useTranslations('auth');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { repeat, ...body } = Object.fromEntries(new FormData(form));
    setDone(false);
    setError('');
    if (body.newPassword !== repeat) return setError(t('reset.mismatch'));
    setBusy(true);
    try {
      await api('/auth/password', { body });
      form.reset();
      setDone(true);
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }

  return (
    <>
      <h1>{t('change.title')}</h1>
      <form className={`card ${styles.form}`} onSubmit={submit}>
        <label>
          {t('change.current')}
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
          />
        </label>
        <label>
          {t('reset.newPassword')}
          <input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
          <span className={styles.hint}>{t('passwordHint')}</span>
        </label>
        <label>
          {t('reset.repeat')}
          <input
            name="repeat"
            type="password"
            autoComplete="new-password"
            maxLength={128}
            required
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {done && <p role="status">{t('change.done')}</p>}
        <button className="primary" disabled={busy}>
          {t('reset.submit')}
        </button>
      </form>
    </>
  );
}
