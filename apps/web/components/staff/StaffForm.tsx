'use client';

import { Check, ChevronLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { STAFF_PAGES, type Staff, type StaffRole } from './staff';
import styles from './staff.module.css';
import { WorkingHours } from './WorkingHours';

const PHONE_INPUT = String.raw`\+?[\d \(\)\-]{10,20}`;

/** Figma «add/edit Administrator» and «add/edit Doctor»: creates when `id` is missing, edits otherwise. */
export function StaffForm({ role, id }: { role: StaffRole; id?: string }) {
  const page = STAFF_PAGES[role];
  const router = useRouter();
  const [person, setPerson] = useState<Staff | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    // There is no GET /staff/:id; the list of one role is short.
    api<Staff[]>(`/staff?role=${role}`).then(
      (all) => {
        const found = all.find((s) => s.id === id);
        if (found) setPerson(found);
        else setError('Не знайдено. Можливо, запис уже видалено.');
      },
      (e: ApiError) => setError(e.message),
    );
  }, [id, role]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const body = {
      fullName: form.fullName,
      email: form.email,
      // An empty phone is not sent: the API keeps it optional but checks any value it gets.
      phone: form.phone.trim() || undefined,
      // On edit an empty password means «keep the old one».
      password: form.password || undefined,
      // Sent even when empty: that is how a specialization is cleared.
      specialization: role === 'DOCTOR' ? form.specialization : undefined,
    };
    setBusy(true);
    setError('');
    try {
      if (id) {
        await api(`/staff/${id}`, { method: 'PATCH', body });
        router.push(page.base);
      } else {
        const created = await api<Staff>('/staff', { body: { ...body, role } });
        // A new doctor has no working hours yet, and without them nobody can book this doctor.
        router.push(role === 'DOCTOR' ? `${page.base}/${created.id}` : page.base);
      }
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !person ||
      !window.confirm(`Видалити ${page.one} ${person.fullName}? Доступ до системи буде закрито.`)
    )
      return;
    setBusy(true);
    setError('');
    try {
      await api(`/staff/${person.id}`, { method: 'DELETE' });
      router.push(page.base);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  const title = id ? (person?.fullName ?? '') : page.add;
  if (id && !person && !error) return null;

  return (
    <>
      <h1>{page.title}</h1>
      <form onSubmit={submit}>
        <div className={`card ${styles.toolbar}`}>
          <Link className={styles.back} href={page.base}>
            <ChevronLeft size={18} aria-hidden />
            {title}
          </Link>
          <button className="primary" disabled={busy || (!!id && !person)}>
            <Check size={18} aria-hidden />
            {id ? 'Зберегти зміни' : 'Додати'}
          </button>
        </div>
        <div className={`card ${styles.form}`}>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {(!id || person) && (
            <>
              <label>
                ПІБ
                <input name="fullName" defaultValue={person?.fullName} maxLength={200} required />
              </label>
              {role === 'DOCTOR' && (
                <label>
                  Спеціалізація
                  <input
                    name="specialization"
                    defaultValue={person?.specialization ?? ''}
                    maxLength={100}
                    placeholder="Стоматолог-терапевт"
                  />
                </label>
              )}
              <label>
                Телефон
                <input
                  name="phone"
                  type="tel"
                  defaultValue={person?.phone ?? ''}
                  placeholder="050 123 45 67"
                  // Rough check so the browser names the field; the API checks the digit count.
                  pattern={PHONE_INPUT}
                  title="Номер з 10–15 цифр, наприклад 050 123 45 67"
                />
              </label>
              <label>
                Електронна пошта
                <input
                  name="email"
                  type="email"
                  defaultValue={person?.email}
                  maxLength={254}
                  required
                />
              </label>
              <label>
                {id ? 'Новий пароль' : 'Пароль'}
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required={!id}
                />
                <span className={styles.hint}>
                  {id
                    ? 'Залиште порожнім, щоб не змінювати. Новий пароль завершить усі сеанси цієї людини.'
                    : 'Щонайменше 8 символів. Передайте його працівникові особисто.'}
                </span>
              </label>
              {person && (
                <button
                  type="button"
                  className={`danger ${styles.remove}`}
                  onClick={remove}
                  disabled={busy}
                >
                  <Trash2 size={16} aria-hidden />
                  Видалити {page.one}
                </button>
              )}
            </>
          )}
        </div>
      </form>
      {role === 'DOCTOR' && person && <WorkingHours doctorId={person.id} />}
    </>
  );
}
