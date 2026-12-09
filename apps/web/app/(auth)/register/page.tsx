'use client';

import { Hospital, Lock, Mail, User } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Field } from '@/components/Field';
import { ApiError, api } from '@/lib/api';
import { useRedirectIfSignedIn } from '@/lib/session';
import styles from '../auth.module.css';

export default function RegisterPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  useRedirectIfSignedIn('/');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await api('/auth/register', { body: form });
      // Registration does not open a session, so sign in with the same credentials.
      await api('/auth/login', { body: { email: form.email, password: form.password } });
      router.replace('/');
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <>
      <form className={styles.form} onSubmit={submit}>
        <Field
          label={t('register.clinicName')}
          icon={Hospital}
          name="clinicName"
          autoComplete="organization"
          maxLength={200}
          required
        />
        <Field
          label={t('register.fullName')}
          icon={User}
          name="fullName"
          autoComplete="name"
          maxLength={200}
          required
        />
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
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          hint={t('passwordHint')}
          required
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className={`primary ${styles.submit}`} disabled={busy}>
          {busy ? t('register.busy') : t('register.submit')}
        </button>
      </form>
      <p className={styles.switch}>
        {t('register.haveAccount')} <Link href="/login">{t('register.login')}</Link>
      </p>
    </>
  );
}
