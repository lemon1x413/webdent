'use client';

import { Eye, EyeOff, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import styles from '../page.module.css';

type AppointmentType = { id: string; name: string; durationMinutes: number; hidden: boolean };

/** A type is hidden instead of deleted, so past appointments keep it. */
export function AppointmentTypes() {
  const t = useTranslations('settings.types');
  const tc = useTranslations('common');
  const [types, setTypes] = useState<AppointmentType[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<AppointmentType[]>('/appointment-types').then(setTypes, (e: ApiError) =>
      setError(e.message),
    );
  }, []);

  async function run(call: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await call();
      setTypes(await api<AppointmentType[]>('/appointment-types'));
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }

  function add(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    event.preventDefault();
    const data = new FormData(form);
    const body = { name: data.get('name'), durationMinutes: Number(data.get('durationMinutes')) };
    void run(() => api('/appointment-types', { body }).then(() => form.reset()));
  }

  const toggle = (type: AppointmentType) =>
    run(() =>
      api(`/appointment-types/${type.id}`, { method: 'PATCH', body: { hidden: !type.hidden } }),
    );

  return (
    <section className={`card ${styles.table} ${styles.types}`}>
      <h2 className={styles.sectionTitle}>{t('title')}</h2>
      {!!types?.length && (
        <table>
          <thead>
            <tr>
              <th>{t('name')}</th>
              <th>{t('duration')}</th>
              <th aria-label={tc('actions')} />
            </tr>
          </thead>
          <tbody>
            {types.map((type) => (
              <tr key={type.id}>
                <td>
                  {type.name}
                  {type.hidden && <span className={styles.hint}> {t('hidden')}</span>}
                </td>
                <td>{tc('minutes', { count: type.durationMinutes })}</td>
                <td className={styles.actions}>
                  <button type="button" disabled={busy} onClick={() => toggle(type)}>
                    {type.hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
                    {type.hidden ? t('show') : t('hide')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {types?.length === 0 && <p className={styles.empty}>{t('empty')}</p>}
      <form className={styles.typeForm} onSubmit={add}>
        <label>
          {t('name')}
          <input name="name" maxLength={100} required />
        </label>
        <label>
          {t('duration')}
          <input
            name="durationMinutes"
            type="number"
            min={15}
            max={480}
            step={15}
            defaultValue={30}
            required
          />
        </label>
        <button className="primary" disabled={busy}>
          <Plus size={16} aria-hidden />
          {t('add')}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
