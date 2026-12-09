'use client';

import { Check, ChevronLeft, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import { useUser } from '@/lib/session';
import { type ImageInfo, ImageGallery } from '../images/ImageGallery';
import { ImageUpload } from '../images/ImageUpload';
import images from '../images/images.module.css';
import page from '../page.module.css';
import { type Chart, ToothChart } from './ToothChart';
import styles from './visits.module.css';

type Visit = {
  id: string;
  toothChart: Chart;
  diagnosis: string | null;
  total: string;
  completedAt: string | null;
  images: ImageInfo[];
  services: { serviceId: string; name: string; price: string; quantity: number }[];
  appointment: {
    startsAt: string;
    patient: { id: string; fullName: string };
    doctor: { id: string; fullName: string };
    type: { name: string } | null;
  };
};

type PriceItem = { id: string; name: string; price: string; hidden: boolean };
type Line = Visit['services'][number];

/** Kopecks, so the running total before a save adds up exactly; the API's total is the real one. */
const kop = (price: string) => Math.round(Number(price) * 100);

export function VisitPage({ id }: { id: string }) {
  const t = useTranslations('visit');
  const tc = useTranslations('common');
  const ti = useTranslations('images');
  const user = useUser();
  const [visit, setVisit] = useState<Visit | null>(null);
  const [chart, setChart] = useState<Chart>({});
  const [diagnosis, setDiagnosis] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [priceList, setPriceList] = useState<PriceItem[]>([]);
  const [adding, setAdding] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  function load(v: Visit) {
    setVisit(v);
    setChart(v.toothChart);
    setDiagnosis(v.diagnosis ?? '');
    setLines(v.services);
  }

  useEffect(() => {
    api<Visit>(`/visits/${id}`).then(load, (e: ApiError) => setError(e.message));
    api<PriceItem[]>('/price-list').then(
      (all) => setPriceList(all.filter((s) => !s.hidden)),
      (e: ApiError) => setError(e.message),
    );
  }, [id]);

  if (!visit) return error ? <p className="error">{error}</p> : null;

  // Only the doctor of the appointment writes the visit, and only until it is finished.
  const isDoctor = visit.appointment.doctor.id === user.id;
  const editable = !visit.completedAt && isDoctor;
  const total = lines.reduce((sum, l) => sum + kop(l.price) * l.quantity, 0);
  const a = visit.appointment;

  function add() {
    const item = priceList.find((s) => s.id === adding);
    if (!item) return;
    setLines((ls) =>
      ls.some((l) => l.serviceId === item.id)
        ? ls.map((l) =>
            l.serviceId === item.id ? { ...l, quantity: Math.min(l.quantity + 1, 32) } : l,
          )
        : [...ls, { serviceId: item.id, name: item.name, price: item.price, quantity: 1 }],
    );
    setAdding('');
    setSaved('');
  }

  const change = (serviceId: string, quantity: number | null) => {
    setLines((ls) =>
      quantity === null
        ? ls.filter((l) => l.serviceId !== serviceId)
        : ls.map((l) => (l.serviceId === serviceId ? { ...l, quantity } : l)),
    );
    setSaved('');
  };

  async function save(finish: boolean) {
    if (finish && !confirm(t('confirmFinish'))) return;
    setBusy(true);
    setError('');
    setSaved('');
    try {
      let v = await api<Visit>(`/visits/${id}`, {
        method: 'PUT',
        body: {
          toothChart: chart,
          diagnosis: diagnosis.trim() || null,
          services: lines.map((l) => ({
            serviceId: l.serviceId,
            quantity: Math.max(1, l.quantity),
          })),
        },
      });
      if (finish) v = await api<Visit>(`/visits/${id}/complete`, { method: 'POST' });
      load(v);
      setSaved(finish ? t('finished') : t('saved'));
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }

  return (
    <>
      <h1>{t('title')}</h1>
      <div className={`card ${page.toolbar}`}>
        <Link className={page.back} href={`/patients/${a.patient.id}`}>
          <ChevronLeft size={18} aria-hidden />
          {a.patient.fullName}
        </Link>
        <span className={styles.muted}>
          {formatDate(a.startsAt)}, {formatTime(a.startsAt)} · {a.doctor.fullName}
          {a.type && ` · ${a.type.name}`}
          {visit.completedAt && ` · ${t('completed')}`}
        </span>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section className="card">
        <h2 className={styles.title}>{t('chart')}</h2>
        <ToothChart
          chart={chart}
          onChange={
            editable
              ? (c) => {
                  setChart(c);
                  setSaved('');
                }
              : undefined
          }
        />
      </section>
      <div className={styles.bottom}>
        <section className="card">
          <h2 className={styles.title}>{t('services')}</h2>
          <div className={styles.lines}>
            <table>
              <thead>
                <tr>
                  <th>{t('service')}</th>
                  <th>{t('quantity')}</th>
                  <th>{t('price')}</th>
                  <th>{t('sum')}</th>
                  {editable && <th />}
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.serviceId}>
                    <td>{l.name}</td>
                    <td>
                      {editable ? (
                        <input
                          className={styles.qty}
                          type="number"
                          min={1}
                          max={32}
                          // 0 stands for a field cleared while typing; it becomes 1 on leaving it.
                          value={l.quantity || ''}
                          aria-label={t('quantityOf', { name: l.name })}
                          onChange={(e) =>
                            change(
                              l.serviceId,
                              Math.min(32, Math.max(0, Math.trunc(Number(e.target.value)))),
                            )
                          }
                          onBlur={() => l.quantity || change(l.serviceId, 1)}
                        />
                      ) : (
                        l.quantity
                      )}
                    </td>
                    <td>{formatMoney(l.price)}</td>
                    <td>{formatMoney(String((kop(l.price) * l.quantity) / 100))}</td>
                    {editable && (
                      <td>
                        <button
                          type="button"
                          className="danger"
                          aria-label={t('removeLine', { name: l.name })}
                          onClick={() => change(l.serviceId, null)}
                        >
                          <Trash2 size={16} aria-hidden />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!lines.length && <p className={styles.muted}>{t('noServices')}</p>}
          {editable && (
            <div className={styles.add}>
              <select
                aria-label={t('fromPriceList')}
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
              >
                <option value="">{t('choosePriceList')}</option>
                {priceList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {formatMoney(s.price)}
                  </option>
                ))}
              </select>
              <button type="button" onClick={add} disabled={!adding}>
                <Plus size={18} aria-hidden />
                {tc('add')}
              </button>
            </div>
          )}
        </section>
        <section className={`card ${styles.side}`}>
          <label>
            {t('diagnosis')}
            <textarea
              value={diagnosis}
              onChange={(e) => {
                setDiagnosis(e.target.value);
                setSaved('');
              }}
              maxLength={5000}
              rows={7}
              readOnly={!editable}
            />
          </label>
          <p className={styles.total}>
            {t('total')}{' '}
            <strong>{formatMoney(editable ? String(total / 100) : visit.total)}</strong>
          </p>
          {saved && <p className={styles.saved}>{saved}</p>}
          {editable && (
            <div className={styles.actions}>
              <button type="button" onClick={() => save(false)} disabled={busy}>
                {tc('save')}
              </button>
              <button type="button" className="primary" onClick={() => save(true)} disabled={busy}>
                <Check size={18} aria-hidden />
                {t('finish')}
              </button>
            </div>
          )}
        </section>
      </div>
      <section className={`card ${images.section}`}>
        <h2 className={images.title}>{ti('title')}</h2>
        {/* Images may come after the visit ends too, e.g. an X-ray taken later the same day. */}
        {isDoctor && (
          <ImageUpload
            visitId={id}
            onUploaded={() =>
              api<Visit>(`/visits/${id}`).then(
                (v) => setVisit(v),
                (e: ApiError) => setError(e.message),
              )
            }
          />
        )}
        {visit.images.length ? (
          <ImageGallery images={visit.images} />
        ) : (
          <p className={images.muted}>{t('noImages')}</p>
        )}
      </section>
    </>
  );
}
