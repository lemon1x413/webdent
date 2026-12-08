'use client';

import { Mail } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { Field } from '@/components/Field';
import { ApiError, api } from '@/lib/api';
import styles from '../auth.module.css';

/** FR-3: asks for a reset link. The answer is the same whether the email exists or not. */
export default function ForgotPasswordPage() {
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
          Якщо ця пошта зареєстрована, ми надіслали на неї лист із посиланням. Посилання діє 1
          годину.
        </p>
      ) : (
        <form className={styles.form} onSubmit={submit}>
          <p className={styles.notice}>
            Вкажіть пошту, і ми надішлемо посилання для нового пароля.
          </p>
          <Field
            label="Електронна пошта"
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
            {busy ? 'Надсилання…' : 'Надіслати посилання'}
          </button>
        </form>
      )}
      <p className={styles.switch}>
        <Link href="/login">Повернутися до входу</Link>
      </p>
    </>
  );
}
