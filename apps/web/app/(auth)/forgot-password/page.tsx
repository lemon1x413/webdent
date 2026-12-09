'use client';

import { Mail } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Field } from '@/components/Field';
import { ApiError, api } from '@/lib/api';
import styles from '../auth.module.css';

/** The answer is the same whether the email exists or not. */
export default function ForgotPasswordPage() {
  const t = useTranslations('auth');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    setBusy(true);
    setError('');
    try {
      await api('/auth/password-reset', { body: { email } });
      setSent(true);
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }

  return (
    <>
      {sent ? (
        <p className={styles.notice} role="status">
          {t('forgot.sent')}
        </p>
      ) : (
        <form className={styles.form} onSubmit={submit}>
          <p className={styles.notice}>{t('forgot.intro')}</p>
          <Field
            label={t('email')}
            icon={Mail}
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@clinic.ua"
            required
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className={`primary ${styles.submit}`} disabled={busy}>
            {busy ? t('forgot.busy') : t('forgot.submit')}
          </button>
        </form>
      )}
      <p className={styles.switch}>
        <Link href="/login">{t('forgot.back')}</Link>
      </p>
    </>
  );
}
