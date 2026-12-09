'use client';

import { Download, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useUser } from '@/lib/session';
import styles from '../page.module.css';

/** FR-7: the owner downloads all clinic data and can delete the clinic with a 30-day grace period. */
export function Settings() {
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
        <h1>Налаштування</h1>
        <div className={`card ${styles.form}`}>
          <p role="status">
            Клініку буде остаточно видалено {formatDate(deleteAfter)}. Вхід до системи вже закрито
            для всіх працівників. На вашу пошту надіслано лист із посиланням, за яким видалення
            можна скасувати до цієї дати.
          </p>
          <Link className={`button ${styles.remove}`} href="/login">
            Перейти до входу
          </Link>
        </div>
      </>
    );

  return (
    <>
      <h1>Налаштування</h1>
      <section className={`card ${styles.form}`}>
        <h2 className={styles.sectionTitle}>Експорт даних</h2>
        <p>
          Архів ZIP з усіма даними клініки: пацієнти, прийоми, рахунки, оплати, прайс-лист і знімки.
          Збережіть його перед видаленням клініки.
        </p>
        {/* A plain link: the browser downloads the file with the session cookie. */}
        <a className={`button ${styles.remove}`} href="/api/clinic/export" download>
          <Download size={16} aria-hidden />
          Завантажити архів
        </a>
      </section>
      <form className={`card ${styles.form} ${styles.section}`} onSubmit={remove}>
        <h2 className={styles.sectionTitle}>Видалення клініки</h2>
        <p>
          Вхід для всіх працівників закриється одразу, а дані буде остаточно видалено через 30 днів.
          До цього видалення можна скасувати за посиланням із листа, який прийде на вашу пошту.
        </p>
        <label>
          Назва клініки
          <input name="clinicName" maxLength={200} autoComplete="off" required />
          <span className={styles.hint}>Введіть: {clinicName}</span>
        </label>
        <label>
          Ваш пароль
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
          Видалити клініку
        </button>
      </form>
    </>
  );
}
