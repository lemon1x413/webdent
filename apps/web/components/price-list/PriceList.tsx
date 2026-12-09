'use client';

import { Pencil, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import styles from '../page.module.css';

/** What /api/price-list returns. */
export type Service = {
  id: string;
  name: string;
  price: string;
  description: string | null;
  hidden: boolean;
};

/** Figma «Owner Price List»: search by name, add, edit. Hidden services stay listed so they can come back. */
export function PriceList() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api<Service[]>('/price-list').then(setServices, (e: ApiError) => setError(e.message));
  }, []);

  // shortcut: filters in the browser, fine for a clinic's price list; use ?search= if it grows to thousands
  const shown = services?.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <>
      <h1>Прайс-лист</h1>
      <div className={`card ${styles.toolbar}`}>
        <label className={styles.search}>
          <Search size={18} aria-hidden />
          <input
            type="search"
            placeholder="Пошук за назвою послуги"
            aria-label="Пошук за назвою послуги"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Link className="button primary" href="/price-list/new">
          <Plus size={18} aria-hidden />
          Додати послугу
        </Link>
      </div>
      <div className={`card ${styles.table}`}>
        {error && <p className="error">{error}</p>}
        {shown?.length === 0 && (
          <p className={styles.empty}>
            {search ? 'Нічого не знайдено.' : 'Прайс-лист порожній. Додайте першу послугу.'}
          </p>
        )}
        {!!shown?.length && (
          <table>
            <thead>
              <tr>
                <th>Послуга</th>
                <th>Ціна</th>
                <th aria-label="Дії" />
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.name}
                    {s.hidden && <span className={styles.hint}> (прихована)</span>}
                  </td>
                  <td>{formatMoney(s.price)}</td>
                  <td className={styles.actions}>
                    <Link className="button" href={`/price-list/${s.id}`}>
                      <Pencil size={16} aria-hidden />
                      Редагувати
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
