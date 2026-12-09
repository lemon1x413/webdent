'use client';

import { Check, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import { METHODS } from './Billing';
import styles from '../page.module.css';

type InvoiceData = {
  visitId: string;
  startsAt: string;
  patient: { id: string; fullName: string; phone: string | null };
  doctor: { id: string; fullName: string };
  lines: { name: string; price: string; quantity: number; sum: string }[];
  total: string;
  paymentStatus: 'UNPAID' | 'PAID';
};

export function Invoice({ visitId }: { visitId: string }) {
  const t = useTranslations('billing');
  const router = useRouter();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<InvoiceData>(`/invoices/${visitId}`).then(setInvoice, (e: ApiError) => setError(e.message));
  }, [visitId]);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const method = new FormData(event.currentTarget).get('method');
    setBusy(true);
    setError('');
    try {
      // The API takes the amount from the visit itself; the client sends only how it was paid.
      await api('/payments', { body: { visitId, method } });
      router.push('/billing');
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{t('title')}</h1>
      <div className={`card ${styles.toolbar}`}>
        <Link className={styles.back} href="/billing">
          <ChevronLeft size={18} aria-hidden />
          {invoice?.patient.fullName ?? t('invoice')}
        </Link>
        {invoice && (
          <span>
            {t('doctorLine', {
              when: `${formatDate(invoice.startsAt)} ${formatTime(invoice.startsAt)}`,
              doctor: invoice.doctor.fullName,
            })}
          </span>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {invoice && (
        <section className={`card ${styles.table}`}>
          <h2 className={styles.sectionTitle}>{t('invoiceTitle')}</h2>
          <table>
            <thead>
              <tr>
                <th>{t('service')}</th>
                <th>{t('price')}</th>
                <th>{t('quantity')}</th>
                <th>{t('total')}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((l, i) => (
                <tr key={i}>
                  <td>{l.name}</td>
                  <td>{formatMoney(l.price)}</td>
                  <td>{l.quantity}</td>
                  <td>{formatMoney(l.sum)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={styles.total}>
                <th colSpan={3}>{t('due')}</th>
                <th>{formatMoney(invoice.total)}</th>
              </tr>
            </tfoot>
          </table>
          {invoice.paymentStatus === 'PAID' ? (
            <p className={styles.paid}>
              <Check size={18} aria-hidden /> {t('paid')}
            </p>
          ) : (
            <form className={styles.pay} onSubmit={pay}>
              <fieldset>
                <legend>{t('methodLegend')}</legend>
                {METHODS.map((value) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="method"
                      value={value}
                      defaultChecked={value === 'CASH'}
                    />
                    {t(`methods.${value}`)}
                  </label>
                ))}
              </fieldset>
              <button className="primary" disabled={busy}>
                <Check size={18} aria-hidden />
                {t('markPaid')}
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
