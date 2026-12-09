'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import styles from '../auth.module.css';

export function CancelDeletion({ token }: { token: string }) {
  const t = useTranslations('auth');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Drop the token from the address bar and history; it stays in memory for the request.
  useEffect(() => window.history.replaceState(null, '', '/cancel-deletion'), []);

  // A button, not a request on load: mail scanners that open links must not cancel anything.
  async function cancel() {
    setBusy(true);
    setError('');
    try {
      await api('/clinic/deletion/cancel', { body: { token } });
      setDone(true);
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }

  if (!token || done)
    return (
      <>
        <p className={styles.notice} role="status">
          {done ? t('cancelDeletion.done') : t('badLink')}
        </p>
        <p className={styles.switch}>
          <Link href="/login">{t('toLogin')}</Link>
        </p>
      </>
    );

  return (
    <div className={styles.form}>
      <p className={styles.notice}>{t('cancelDeletion.intro')}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className={`primary ${styles.submit}`} disabled={busy} onClick={cancel}>
        {busy ? t('cancelDeletion.busy') : t('cancelDeletion.submit')}
      </button>
    </div>
  );
}
