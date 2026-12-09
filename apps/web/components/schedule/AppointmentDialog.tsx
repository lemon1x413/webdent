'use client';

import Link from 'next/link';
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

export const STATUS = { SCHEDULED: 'Заплановано', COMPLETED: 'Завершено', NO_SHOW: 'Не прийшов' };

type Mode = 'view' | 'move' | 'cancel';

/** UC-06 and UC-07 from the grid: what the appointment is, and moving or cancelling it. */
export function AppointmentDialog(props: {
  appointment: Appointment;
  doctors: Staff[];
  /** The doctor's own schedule: no moving or cancelling, but a no-show once the visit began. */
  mine: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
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
    if (!start) return setError('Оберіть вільний час.');
    send(`/appointments/${a.id}`, 'PATCH', { date, start, doctorId });
  }

  function cancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = (new FormData(event.currentTarget).get('reason') as string).trim();
    send(`/appointments/${a.id}/cancel`, 'POST', { reason: reason || undefined });
  }

  const title = a.patient?.fullName ?? a.note ?? 'Перерва';
  const when = `${formatDate(a.startsAt)}, ${formatTime(a.startsAt)}–${formatTime(a.endsAt)}`;

  return (
    <dialog ref={ref} className={styles.dialog} onClose={props.onClose}>
      <h2>{title}</h2>
      <p className={styles.meta}>
        {when} · {a.doctor.fullName}
        {a.type && ` · ${a.type.name}`}
        {a.kind === 'VISIT' && ` · ${STATUS[a.status]}`}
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
                Картка пацієнта
              </Link>
            )}
            {!props.mine && open && a.kind === 'VISIT' && (
              <button type="button" onClick={() => setMode('move')}>
                Перенести
              </button>
            )}
            {props.mine && a.kind === 'VISIT' && a.status !== 'NO_SHOW' && (
              <button type="button" className="primary" disabled={busy} onClick={openVisit}>
                {open ? 'Почати прийом' : 'Переглянути прийом'}
              </button>
            )}
            {canNoShow && (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => send(`/appointments/${a.id}/no-show`, 'POST', {})}
              >
                Не прийшов
              </button>
            )}
            {!props.mine && open && (
              <button type="button" className="danger" onClick={() => setMode('cancel')}>
                Скасувати {a.kind === 'VISIT' ? 'запис' : 'перерву'}
              </button>
            )}
            <button>Закрити</button>
          </div>
        </form>
      )}

      {mode === 'move' && (
        <form onSubmit={move}>
          <label>
            Лікар
            <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              {props.doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Дата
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
              Назад
            </button>
            <button className="primary" disabled={busy}>
              Перенести
            </button>
          </div>
        </form>
      )}

      {mode === 'cancel' && (
        <form onSubmit={cancel}>
          <label>
            Причина{a.kind === 'BREAK' && ' (необов’язково)'}
            <textarea name="reason" maxLength={1000} rows={2} required={a.kind === 'VISIT'} />
          </label>
          <div className={styles.buttons}>
            <button type="button" onClick={() => setMode('view')}>
              Назад
            </button>
            <button className="primary" disabled={busy}>
              Скасувати {a.kind === 'VISIT' ? 'запис' : 'перерву'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
