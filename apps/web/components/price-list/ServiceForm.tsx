'use client';

import { Check, ChevronLeft, Eye, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import type { Service } from './PriceList';
import styles from '../page.module.css';

/** Figma «Owner add Service» / «Owner edit Service»: creates when `id` is missing, edits otherwise. */
export function ServiceForm({ id }: { id?: string }) {
  const router = useRouter();
  const [service, setService] = useState<Service | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    // There is no GET /price-list/:id; the list is short.
    api<Service[]>('/price-list').then(
      (all) => {
        const found = all.find((s) => s.id === id);
        if (found) setService(found);
        else setError('Послугу не знайдено. Можливо, її вже видалено.');
      },
      (e: ApiError) => setError(e.message),
    );
  }, [id]);

  async function send(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
      router.push('/price-list');
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    // Sent even when empty: that is how a description is cleared.
    const body = { name: form.name, price: Number(form.price), description: form.description };
    void send(() =>
      id ? api(`/price-list/${id}`, { method: 'PATCH', body }) : api('/price-list', { body }),
    );
  }

  function remove() {
    if (
      service &&
      window.confirm(
        `Видалити послугу «${service.name}»? Якщо її вже додавали до прийомів, вона лише зникне з вибору, а рахунки її збережуть.`,
      )
    )
      void send(() => api(`/price-list/${service.id}`, { method: 'DELETE' }));
  }

  if (id && !service && !error) return null;

  return (
    <>
      <h1>Прайс-лист</h1>
      <form onSubmit={submit}>
        <div className={`card ${styles.toolbar}`}>
          <Link className={styles.back} href="/price-list">
            <ChevronLeft size={18} aria-hidden />
            {id ? (service?.name ?? '') : 'Нова послуга'}
          </Link>
          <button className="primary" disabled={busy || (!!id && !service)}>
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
          {(!id || service) && (
            <>
              {service?.hidden && (
                <p className={styles.hint}>
                  Послугу приховано: лікарі не бачать її у виборі, рахунки старих прийомів її
                  зберігають.
                </p>
              )}
              <label>
                Назва послуги
                <input name="name" defaultValue={service?.name} maxLength={200} required />
              </label>
              <label>
                Ціна, грн
                <input
                  name="price"
                  type="number"
                  min="0.01"
                  max="99999999.99"
                  step="0.01"
                  defaultValue={service?.price}
                  required
                />
                <span className={styles.hint}>
                  Нова ціна діє для нових прийомів; уже складені рахунки не зміняться.
                </span>
              </label>
              <label>
                Опис
                <textarea
                  name="description"
                  rows={4}
                  maxLength={1000}
                  defaultValue={service?.description ?? ''}
                  placeholder="Що входить у послугу"
                />
              </label>
              {service &&
                (service.hidden ? (
                  <button
                    type="button"
                    className={styles.remove}
                    disabled={busy}
                    onClick={() =>
                      send(() =>
                        api(`/price-list/${service.id}`, {
                          method: 'PATCH',
                          body: { hidden: false },
                        }),
                      )
                    }
                  >
                    <Eye size={16} aria-hidden />
                    Повернути до прайс-листа
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`danger ${styles.remove}`}
                    onClick={remove}
                    disabled={busy}
                  >
                    <Trash2 size={16} aria-hidden />
                    Видалити послугу
                  </button>
                ))}
            </>
          )}
        </div>
      </form>
    </>
  );
}
