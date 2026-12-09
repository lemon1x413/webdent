'use client';

import { Lock, Mail } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Field } from '@/components/Field';
import { ApiError, api } from '@/lib/api';
import { useRedirectIfSignedIn } from '@/lib/session';
import styles from '../auth.module.css';

/** `next` is the page to return to (already checked by safeNext); `expired` explains why we are here. */
export function LoginForm({ next, expired }: { next: string; expired: boolean }) {
  const t = useTranslations('auth');
  const router = useRouter();
  useRedirectIfSignedIn(next);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('/auth/login', {
        body: { email: form.get('email'), password: form.get('password') },
      });
      router.replace(next);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <>
      <form className={styles.form} onSubmit={submit}>
        {expired && <p className={styles.notice}>{t('login.expired')}</p>}
        <Field
          label={t('email')}
          icon={Mail}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@clinic.ua"
          required
        />
        <Field
          label={t('password')}
          icon={Lock}
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Link className={styles.forgot} href="/forgot-password">
          {t('login.forgot')}
        </Link>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className={`primary ${styles.submit}`} disabled={busy}>
          {busy ? t('login.busy') : t('login.submit')}
        </button>
      </form>
      <p className={styles.switch}>
        {t('login.noAccount')} <Link href="/register">{t('login.register')}</Link>
      </p>
    </>
  );
}
