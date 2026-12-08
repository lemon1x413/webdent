'use client';

import { Eye, Pencil, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { useUser } from '@/lib/session';
import styles from '../page.module.css';
import type { Patient } from './patient';

/** Figma «Admin Patients» / «Doctor Patients»: UC-09 search by name or phone. */
export function PatientList() {
  const { role } = useUser();
  const canEdit = role !== 'DOCTOR';
  const [patients, setPatients] = useState<Patient[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    // The API searches (by digits of the phone too); wait for a pause in typing.
    const timer = setTimeout(() => {
      const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      api<Patient[]>(`/patients${query}`).then(
        (found) => {
          setPatients(found);
          setError('');
        },
        (e: ApiError) => setError(e.message),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <>
      <h1>Пацієнти</h1>
      <div className={`card ${styles.toolbar}`}>
        <label className={styles.search}>
          <Search size={18} aria-hidden />
          <input
            type="search"
            placeholder="Пошук за ПІБ або телефоном"
            aria-label="Пошук за ПІБ або телефоном"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {canEdit && (
          <Link className="button primary" href="/patients/new">
            <Plus size={18} aria-hidden />
            Додати пацієнта
          </Link>
        )}
      </div>
      <div className={`card ${styles.table}`}>
        {error && <p className="error">{error}</p>}
        {patients?.length === 0 && (
          <p className={styles.empty}>{search ? 'Нікого не знайдено.' : 'Пацієнтів ще немає.'}</p>
        )}
        {!!patients?.length && (
          <table>
            <thead>
              <tr>
                <th>ПІБ</th>
                <th>Телефон</th>
                <th>Електронна пошта</th>
                <th aria-label="Дії" />
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id}>
                  <td>{p.fullName}</td>
                  <td>{p.phone}</td>
                  <td>{p.email ?? '—'}</td>
                  <td className={styles.actions}>
                    <Link className="button" href={`/patients/${p.id}`}>
                      {canEdit ? <Pencil size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                      {canEdit ? 'Редагувати' : 'Переглянути'}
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
