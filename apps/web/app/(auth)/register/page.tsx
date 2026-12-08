'use client';

import { Hospital, Lock, Mail, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Field } from '@/components/Field';
import { ApiError, api } from '@/lib/api';
import { useRedirectIfSignedIn } from '@/lib/session';
import styles from '../auth.module.css';

/** FR-2 / UC-1: the clinic and its owner account are created together. */
export default function RegisterPage() {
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
          label="Назва клініки"
          icon={Hospital}
          name="clinicName"
          autoComplete="organization"
          maxLength={200}
          required
        />
        <Field
          label="Ваше ПІБ"
          icon={User}
          name="fullName"
          autoComplete="name"
          maxLength={200}
          required
        />
        <Field
          label="Електронна пошта"
          icon={Mail}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@clinic.ua"
          required
        />
        <Field
          label="Пароль"
          icon={Lock}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          hint="Щонайменше 8 символів."
          required
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className={`primary ${styles.submit}`} disabled={busy}>
          {busy ? 'Реєстрація…' : 'Зареєструвати клініку'}
        </button>
      </form>
      <p className={styles.switch}>
        Уже маєте обліковий запис? <Link href="/login">Увійти</Link>
      </p>
    </>
  );
}
