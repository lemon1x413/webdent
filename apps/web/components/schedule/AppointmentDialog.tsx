'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { clinicClock, clinicToday } from '@/lib/clinic-time';
import { formatDate, formatTime } from '@/lib/format';
import type { Staff } from '../staff/staff';
import styles from './schedule.module.css';
import { SlotPicker, freshSlots, useSlots } from './slots';

export type Appointment = {
  id: string;
  kind: 'VISIT' | 'BREAK';
  status: 'SCHEDULED' | 'COMPLETED' | 'NO_SHOW';
  startsAt: string;
  endsAt: string;
  note: string | null;
  patient: { id: string; fullName: string; phone: string } | null;
  type: { id: string; name: string } | null;
  doctor: { id: string; fullName: string };
};

type Mode = 'view' | 'move' | 'cancel';

export function AppointmentDialog(props: {
  appointment: Appointment;
  doctors: Staff[];
  /** The doctor's own schedule: no moving or cancelling, but a no-show once the visit began. */
  mine: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('schedule');
  const tc = useTranslations('common');
  const tStatus = useTranslations('appointmentStatus');
  const a = props.appointment;
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>('view');
  const [date, setDate] = useState(clinicClock(a.startsAt).day);
  const [doctorId, setDoctorId] = useState(a.doctor.id);
  const [start, setStart] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // shortcut: slots come from the visit type's current length and count the visit's own time as busy; fine while types rarely change
  const {
    slots,
    setSlots,
    error: slotsError,
  } = useSlots(mode === 'move' ? doctorId : '', a.type?.id ?? '', date);
  // A started or finished visit stays as it is; the API refuses anything else too.
  const open = a.status === 'SCHEDULED';
  const canStart = !open || clinicClock(a.startsAt).day <= clinicToday();
  const canNoShow =
    props.mine && open && a.kind === 'VISIT' && Date.parse(a.startsAt) <= Date.now();

  useEffect(() => ref.current?.showModal(), []);
  useEffect(() => setStart(''), [doctorId, date]);

  async function send(path: string, method: string, body: object) {
    setBusy(true);
    setError('');
    try {
      await api(path, { method, body });
      props.onChanged();
    } catch (e) {
      const err = e as ApiError;
      const fresh = freshSlots(err);
      if (fresh) {
        setSlots(fresh);
        setStart('');
      }
      setError(err.message);
      setBusy(false);
    }
  }

  /** UC-08: starting twice returns the same visit, so this also reopens a started or finished one. */
  async function openVisit() {
    setBusy(true);
    try {
      const visit = await api<{ id: string }>('/visits', { body: { appointmentId: a.id } });
      router.push(`/visits/${visit.id}`);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  function move(event: FormEvent) {
    event.preventDefault();
    if (!start) return setError(t('pickSlot'));
    send(`/appointments/${a.id}`, 'PATCH', { date, start, doctorId });
  }

  function cancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = (new FormData(event.currentTarget).get('reason') as string).trim();
    send(`/appointments/${a.id}/cancel`, 'POST', { reason: reason || undefined });
  }

  const title = a.patient?.fullName ?? a.note ?? t('break');
  const when = `${formatDate(a.startsAt)}, ${formatTime(a.startsAt)}–${formatTime(a.endsAt)}`;

  return (
    <dialog ref={ref} className={styles.dialog} onClose={props.onClose}>
      <h2>{title}</h2>
      <p className={styles.meta}>
        {when} · {a.doctor.fullName}
        {a.type && ` · ${a.type.name}`}
        {a.kind === 'VISIT' && ` · ${tStatus(a.status)}`}
      </p>
      {a.patient && <p className={styles.meta}>{a.patient.phone}</p>}
      {a.kind === 'VISIT' && a.note && <p className={styles.meta}>{a.note}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {mode === 'view' && (
        <form method="dialog">
          <div className={styles.buttons}>
            {a.patient && (
              <Link className="button" href={`/patients/${a.patient.id}`}>
                {t('patientCard')}
              </Link>
            )}
            {!props.mine && open && a.kind === 'VISIT' && (
              <button type="button" onClick={() => setMode('move')}>
                {t('move')}
              </button>
            )}
            {props.mine && a.kind === 'VISIT' && a.status !== 'NO_SHOW' && canStart && (
              <button type="button" className="primary" disabled={busy} onClick={openVisit}>
                {open ? t('startVisit') : t('viewVisit')}
              </button>
            )}
            {canNoShow && (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => send(`/appointments/${a.id}/no-show`, 'POST', {})}
              >
                {t('noShow')}
              </button>
            )}
            {!props.mine && open && (
              <button type="button" className="danger" onClick={() => setMode('cancel')}>
                {a.kind === 'VISIT' ? t('cancelVisit') : t('cancelBreak')}
              </button>
            )}
            <button>{tc('close')}</button>
          </div>
        </form>
      )}

      {mode === 'move' && (
        <form onSubmit={move}>
          <label>
            {tc('doctor')}
            <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              {props.doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tc('date')}
            <input
              type="date"
              value={date}
              min={clinicToday()}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
          {slotsError && <p className="error">{slotsError}</p>}
          <SlotPicker slots={slots} value={start} onChange={setStart} />
          <div className={styles.buttons}>
            <button type="button" onClick={() => setMode('view')}>
              {tc('back')}
            </button>
            <button className="primary" disabled={busy}>
              {t('move')}
            </button>
          </div>
        </form>
      )}

      {mode === 'cancel' && (
        <form onSubmit={cancel}>
          <label>
            {a.kind === 'BREAK' ? t('reasonOptional') : t('reason')}
            <textarea name="reason" maxLength={1000} rows={2} required={a.kind === 'VISIT'} />
          </label>
          <div className={styles.buttons}>
            <button type="button" onClick={() => setMode('view')}>
              {tc('back')}
            </button>
            <button className="primary" disabled={busy}>
              {a.kind === 'VISIT' ? t('cancelVisit') : t('cancelBreak')}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
