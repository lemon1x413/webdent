'use client';

import { Receipt } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { addDays, clinicToday } from '@/lib/clinic-time';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import styles from '../page.module.css';

type Person = { id: string; fullName: string };

type Unpaid = {
  id: string;
  total: string;
  appointment: { startsAt: string; patient: Person & { phone: string | null }; doctor: Person };
};

type Payment = {
  id: string;
  amount: string;
  method: 'CASH' | 'CARD';
  paidAt: string;
  receivedBy: Person;
  visit: { id: string; appointment: { patient: Person } };
};

/** Names are under billing.methods in messages/*.json. */
export const METHODS = ['CASH', 'CARD'] as const;

export function Billing() {
  const t = useTranslations('billing');
  const tc = useTranslations('common');
  const [unpaid, setUnpaid] = useState<Unpaid[] | null>(null);
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [error, setError] = useState('');
  const [to, setTo] = useState(clinicToday);
  const [from, setFrom] = useState(() => addDays(clinicToday(), -29));

  useEffect(() => {
    api<Unpaid[]>('/invoices').then(setUnpaid, (e: ApiError) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!from || !to || from > to) return;
    api<Payment[]>(`/payments?from=${from}&to=${to}`).then(setPayments, (e: ApiError) =>
      setError(e.message),
    );
  }, [from, to]);

  const received = payments?.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0) ?? 0;

  return (
    <>
      <h1>{t('title')}</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section className={`card ${styles.table}`}>
        <h2 className={styles.sectionTitle}>{t('awaiting')}</h2>
        {unpaid?.length === 0 && <p className={styles.empty}>{t('noUnpaid')}</p>}
        {!!unpaid?.length && (
          <table>
            <thead>
              <tr>
                <th>{t('visitDate')}</th>
                <th>{t('patient')}</th>
                <th>{tc('doctor')}</th>
                <th>{t('total')}</th>
                <th aria-label={tc('actions')} />
              </tr>
            </thead>
            <tbody>
              {unpaid.map((v) => (
                <tr key={v.id}>
                  <td>
                    {formatDate(v.appointment.startsAt)} {formatTime(v.appointment.startsAt)}
                  </td>
                  <td>{v.appointment.patient.fullName}</td>
                  <td>{v.appointment.doctor.fullName}</td>
                  <td>{formatMoney(v.total)}</td>
                  <td className={styles.actions}>
                    <Link className="button primary" href={`/billing/${v.id}`}>
                      <Receipt size={16} aria-hidden />
                      {t('invoice')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={`card ${styles.table} ${styles.section}`}>
        <div className={styles.toolbar}>
          <h2 className={styles.sectionTitle}>{t('history')}</h2>
          <div className={styles.period}>
            <label>
              {t('from')}
              <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              {t('to')}
              <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
        </div>
        {payments?.length === 0 && <p className={styles.empty}>{t('noPayments')}</p>}
        {!!payments?.length && (
          <table>
            <thead>
              <tr>
                <th>{t('paidAt')}</th>
                <th>{t('patient')}</th>
                <th>{t('method')}</th>
                <th>{t('receivedBy')}</th>
                <th>{t('total')}</th>
                <th aria-label={tc('actions')} />
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td>
                    {formatDate(p.paidAt)} {formatTime(p.paidAt)}
                  </td>
                  <td>{p.visit.appointment.patient.fullName}</td>
                  <td>{t(`methods.${p.method}`)}</td>
                  <td>{p.receivedBy.fullName}</td>
                  <td>{formatMoney(p.amount)}</td>
                  <td className={styles.actions}>
                    <Link className="button" href={`/billing/${p.visit.id}`}>
                      {t('invoice')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={styles.total}>
                <th colSpan={4}>{t('periodTotal')}</th>
                <th colSpan={2}>{formatMoney(String(received / 100))}</th>
              </tr>
            </tfoot>
          </table>
        )}
      </section>
    </>
  );
}
