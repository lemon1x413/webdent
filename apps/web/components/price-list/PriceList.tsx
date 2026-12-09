'use client';

import { Pencil, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import styles from '../page.module.css';

export type Service = {
  id: string;
  name: string;
  price: string;
  description: string | null;
  hidden: boolean;
};

/** Hidden services stay listed so they can come back. */
export function PriceList() {
  const t = useTranslations('priceList');
  const tc = useTranslations('common');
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
      <h1>{t('title')}</h1>
      <div className={`card ${styles.toolbar}`}>
        <label className={styles.search}>
          <Search size={18} aria-hidden />
          <input
            type="search"
            placeholder={t('search')}
            aria-label={t('search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Link className="button primary" href="/price-list/new">
          <Plus size={18} aria-hidden />
          {t('add')}
        </Link>
      </div>
      <div className={`card ${styles.table}`}>
        {error && <p className="error">{error}</p>}
        {shown?.length === 0 && (
          <p className={styles.empty}>{search ? t('nothingFound') : t('empty')}</p>
        )}
        {!!shown?.length && (
          <table>
            <thead>
              <tr>
                <th>{t('service')}</th>
                <th>{t('price')}</th>
                <th aria-label={tc('actions')} />
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.name}
                    {s.hidden && <span className={styles.hint}>{t('hidden')}</span>}
                  </td>
                  <td>{formatMoney(s.price)}</td>
                  <td className={styles.actions}>
                    <Link className="button" href={`/price-list/${s.id}`}>
                      <Pencil size={16} aria-hidden />
                      {tc('edit')}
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
