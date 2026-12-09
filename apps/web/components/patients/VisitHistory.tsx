'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import styles from '../page.module.css';
import type { HistoryVisit } from './patient';

/** Figma «History of visits»: FR-16, the patient's visits, newest first. */
export function VisitHistory({ patientId }: { patientId: string }) {
  const [visits, setVisits] = useState<HistoryVisit[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    // The API lists oldest first (a medical record reads in order); the card shows the latest on top.
    api<HistoryVisit[]>(`/patients/${patientId}/history`).then(
      (all) => setVisits([...all].reverse()),
      (e: ApiError) => setError(e.message),
    );
  }, [patientId]);

  return (
    <section className={`card ${styles.table} ${styles.section}`}>
      <h2 className={styles.sectionTitle}>Історія візитів</h2>
      {error && <p className="error">{error}</p>}
      {visits?.length === 0 && <p className={styles.empty}>Візитів ще не було.</p>}
      {!!visits?.length && (
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Час</th>
              <th>Лікар</th>
              <th>Тип прийому</th>
              <th>Сума</th>
              <th>Стан</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((v) => (
              <tr key={v.id}>
                <td>
                  <Link href={`/visits/${v.id}`}>{formatDate(v.appointment.startsAt)}</Link>
                </td>
                <td>{formatTime(v.appointment.startsAt)}</td>
                <td>{v.appointment.doctor.fullName}</td>
                <td>{v.appointment.type?.name ?? '—'}</td>
                <td>{formatMoney(v.total)}</td>
                <td>
                  {!v.completedAt
                    ? 'Триває'
                    : v.paymentStatus === 'PAID'
                      ? 'Оплачено'
                      : 'Не оплачено'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
