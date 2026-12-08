'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { Field } from '@/components/Field';
import { ApiError, api } from '@/lib/api';
import styles from '../auth.module.css';

export function ResetPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Drop the token from the address bar and history; it stays in memory for the request.
  useEffect(() => window.history.replaceState(null, '', '/reset-password'), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('newPassword') !== form.get('repeat')) {
      setError('Паролі не збігаються.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      // Sent in the body, not the URL, so it does not end up in server logs.
      await api('/auth/password-reset/confirm', {
        body: { token, newPassword: form.get('newPassword') },
      });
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
          {done
            ? 'Пароль змінено. Увійдіть з новим паролем.'
            : 'Посилання неповне. Відкрийте його з листа ще раз.'}
        </p>
        <p className={styles.switch}>
          <Link href="/login">Перейти до входу</Link>
        </p>
      </>
    );

  return (
    <form className={styles.form} onSubmit={submit}>
      <Field
        label="Новий пароль"
        icon={Lock}
        name="newPassword"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        hint="Щонайменше 8 символів."
        required
      />
      <Field
        label="Повторіть пароль"
        icon={Lock}
        name="repeat"
        type="password"
        autoComplete="new-password"
        required
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className={`primary ${styles.submit}`} disabled={busy}>
        {busy ? 'Збереження…' : 'Зберегти пароль'}
      </button>
    </form>
  );
}
