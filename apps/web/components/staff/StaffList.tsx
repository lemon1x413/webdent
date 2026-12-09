'use client';

import { Pencil, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { STAFF_BASE, type Staff, type StaffRole } from './staff';
import styles from '../page.module.css';

export function StaffList({ role }: { role: StaffRole }) {
  const t = useTranslations('common');
  const tp = useTranslations(`staff.${role}`);
  const base = STAFF_BASE[role];
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api<Staff[]>(`/staff?role=${role}`).then(setStaff, (e: ApiError) => setError(e.message));
  }, [role]);

  // shortcut: filters in the browser, fine for a clinic's handful of staff; use ?search= if lists grow
  const shown = staff?.filter((s) =>
    s.fullName.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <h1>{tp('title')}</h1>
      <div className={`card ${styles.toolbar}`}>
        <label className={styles.search}>
          <Search size={18} aria-hidden />
          <input
            type="search"
            placeholder={t('searchByName')}
            aria-label={t('searchByName')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Link className="button primary" href={`${base}/new`}>
          <Plus size={18} aria-hidden />
          {tp('add')}
        </Link>
      </div>
      <div className={`card ${styles.table}`}>
        {error && <p className="error">{error}</p>}
        {shown?.length === 0 && (
          <p className={styles.empty}>{search ? t('nobodyFound') : t('noneYet')}</p>
        )}
        {!!shown?.length && (
          <table>
            <thead>
              <tr>
                <th>{t('fullName')}</th>
                {role === 'DOCTOR' && <th>{t('specialization')}</th>}
                <th>{t('phone')}</th>
                <th>{t('email')}</th>
                <th aria-label={t('actions')} />
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id}>
                  <td>{s.fullName}</td>
                  {role === 'DOCTOR' && <td>{s.specialization ?? '—'}</td>}
                  <td>{s.phone ?? '—'}</td>
                  <td>{s.email}</td>
                  <td className={styles.actions}>
                    <Link className="button" href={`${base}/${s.id}`}>
                      <Pencil size={16} aria-hidden />
                      {t('edit')}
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
