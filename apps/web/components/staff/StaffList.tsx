'use client';

import { Pencil, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { STAFF_PAGES, type Staff, type StaffRole } from './staff';
import styles from './staff.module.css';

/** Figma «Owner Admins» / «Admin Doctors»: search by name, add, edit. */
export function StaffList({ role }: { role: StaffRole }) {
  const page = STAFF_PAGES[role];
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
      <h1>{page.title}</h1>
      <div className={`card ${styles.toolbar}`}>
        <label className={styles.search}>
          <Search size={18} aria-hidden />
          <input
            type="search"
            placeholder="Пошук за ПІБ"
            aria-label="Пошук за ПІБ"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Link className={`button primary ${styles.add}`} href={`${page.base}/new`}>
          <Plus size={18} aria-hidden />
          {page.add}
        </Link>
      </div>
      <div className={`card ${styles.table}`}>
        {error && <p className="error">{error}</p>}
        {shown?.length === 0 && (
          <p className={styles.empty}>{search ? 'Нікого не знайдено.' : 'Ще нікого не додано.'}</p>
        )}
        {!!shown?.length && (
          <table>
            <thead>
              <tr>
                <th>ПІБ</th>
                {role === 'DOCTOR' && <th>Спеціалізація</th>}
                <th>Телефон</th>
                <th>Електронна пошта</th>
                <th aria-label="Дії" />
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
                    <Link className="button" href={`${page.base}/${s.id}`}>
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
