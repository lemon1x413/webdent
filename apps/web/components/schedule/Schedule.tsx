'use client';

import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type CSSProperties, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { addDays, clinicClock, clinicToday, weekdayOf } from '@/lib/clinic-time';
import { formatTime } from '@/lib/format';
import { useUser } from '@/lib/session';
import type { Staff } from '../staff/staff';
import { type Appointment, AppointmentDialog } from './AppointmentDialog';
import styles from './schedule.module.css';

type View = 'day' | 'week';

type Column = { key: string; title: string; subtitle?: string; today?: boolean };

const HOUR_PX = 80;
/** The grid shows 08:00–20:00 and grows to fit anything booked outside it. */
const DAY_START = 8 * 60;
const DAY_END = 20 * 60;

/**
 * Figma «WeeklySchedule» (FR-9): the day of every doctor side by side, or one doctor's week.
 * A doctor gets «DoctorSchedule» from the same grid: only their own column, nothing to book.
 */
export function Schedule(props: { date?: string; view: View; doctorId?: string }) {
  const t = useTranslations('schedule');
  const tc = useTranslations('common');
  const tDay = useTranslations('weekdays.short');
  const label = (day: string) =>
    `${tDay(String(weekdayOf(day)))} ${day.slice(8)}.${day.slice(5, 7)}`;
  const router = useRouter();
  const user = useUser();
  const mine = user.role === 'DOCTOR';
  const base = mine ? '/my-schedule' : '/schedule';
  const today = clinicToday();
  const date = props.date ?? today;
  const { view } = props;
  const [doctors, setDoctors] = useState<Staff[] | null>(null);
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [from, setFrom] = useState(date);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState<Appointment | null>(null);
  const [reload, setReload] = useState(0);

  // Remembered for a year, so the sidebar link opens the view chosen last time (see view.ts).
  useEffect(() => {
    document.cookie = `scheduleView=${view}; path=/; max-age=31536000; samesite=lax`;
  }, [view]);
  const doctorId = props.doctorId ?? doctors?.[0]?.id;

  useEffect(() => {
    // A doctor cannot list the staff, and the API shows them only their own appointments anyway.
    if (mine) {
      const { id, fullName } = user;
      setDoctors([{ id, fullName, role: 'DOCTOR', phone: null, specialization: null, email: '' }]);
    } else {
      api<Staff[]>('/staff?role=DOCTOR').then(setDoctors, (e: ApiError) => setError(e.message));
    }
  }, [mine, user]);

  useEffect(() => {
    if (view === 'week' && !doctorId) return;
    const query = new URLSearchParams({ date, view });
    if (view === 'week') query.set('doctorId', doctorId!);
    api<{ from: string; appointments: Appointment[] }>(`/appointments?${query}`).then(
      (res) => {
        setFrom(res.from);
        setAppointments(res.appointments);
        setError('');
      },
      (e: ApiError) => setError(e.message),
    );
  }, [date, view, doctorId, reload]);

  const href = (changes: { date?: string; view?: View; doctor?: string }) => {
    const query = new URLSearchParams({ date, view });
    if (doctorId && !mine) query.set('doctor', doctorId);
    for (const [k, v] of Object.entries(changes)) if (v) query.set(k, v);
    return `${base}?${query}`;
  };

  const step = view === 'week' ? 7 : 1;
  const days = view === 'week' ? [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(from, i)) : [date];
  const columns: Column[] =
    view === 'week'
      ? days.map((d) => ({ key: d, title: label(d), today: d === today }))
      : (doctors ?? []).map((d) => ({
          key: d.id,
          title: d.fullName,
          subtitle: d.specialization ?? undefined,
        }));

  const placed = (appointments ?? []).map((a) => {
    const start = clinicClock(a.startsAt);
    // An appointment never crosses midnight, so the end shares the start's day.
    const end = start.minutes + (Date.parse(a.endsAt) - Date.parse(a.startsAt)) / 60_000;
    return { ...a, column: view === 'week' ? start.day : a.doctor.id, start: start.minutes, end };
  });
  const top = Math.floor(Math.min(DAY_START, ...placed.map((a) => a.start)) / 60) * 60;
  const bottom = Math.ceil(Math.max(DAY_END, ...placed.map((a) => a.end)) / 60) * 60;
  const hours = Array.from({ length: (bottom - top) / 60 }, (_, i) => top / 60 + i);
  const range =
    view === 'week' ? `${label(days[0])} — ${label(days[6])}.${days[6].slice(0, 4)}` : label(date);

  return (
    <>
      <h1>{mine ? t('mine') : t('title')}</h1>
      <div className={`card ${styles.toolbar}`}>
        <div className={styles.dates}>
          <Link
            className="button"
            href={href({ date: addDays(date, -step) })}
            aria-label={t('previous')}
          >
            <ChevronLeft size={18} aria-hidden />
          </Link>
          <span className={styles.range}>
            {range}
            {view === 'day' && `.${date.slice(0, 4)}`}
          </span>
          <Link
            className="button"
            href={href({ date: addDays(date, step) })}
            aria-label={t('next')}
          >
            <ChevronRight size={18} aria-hidden />
          </Link>
          <Link className="button" href={href({ date: today })}>
            {t('today')}
          </Link>
        </div>
        <div className={styles.dates}>
          {view === 'week' && !mine && doctors && (
            <select
              aria-label={tc('doctor')}
              value={doctorId}
              onChange={(e) => router.push(href({ doctor: e.target.value }))}
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          )}
          {!mine && (
            <Link
              className="button primary"
              href={`/schedule/new?date=${date}${view === 'week' && doctorId ? `&doctor=${doctorId}` : ''}`}
            >
              <Plus size={18} aria-hidden />
              {t('book')}
            </Link>
          )}
          <nav className={styles.views} aria-label={t('views')}>
            <Link href={href({ view: 'day' })} aria-current={view === 'day' ? 'page' : undefined}>
              {t('day')}
            </Link>
            <Link href={href({ view: 'week' })} aria-current={view === 'week' ? 'page' : undefined}>
              {t('week')}
            </Link>
          </nav>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {doctors?.length === 0 && (
        <p className={`card ${styles.empty}`}>
          {t('noDoctors')} <Link href="/doctors/new">{t('addDoctor')}</Link>
        </p>
      )}
      {!!columns.length && (
        <div className={`card ${styles.grid}`}>
          <div
            className={styles.inner}
            style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(120px, 1fr))` }}
          >
            <div className={styles.corner} />
            {columns.map((c) => (
              <div key={c.key} className={`${styles.head} ${c.today ? styles.today : ''}`}>
                {c.title}
                {c.subtitle && <small>{c.subtitle}</small>}
              </div>
            ))}
            <div className={styles.hours}>
              {hours.map((h) => (
                <span key={h} style={{ height: HOUR_PX }}>
                  {String(h).padStart(2, '0')}:00
                </span>
              ))}
            </div>
            {columns.map((c) => (
              <div
                key={c.key}
                className={`${styles.column} ${c.today ? styles.today : ''}`}
                style={{ height: hours.length * HOUR_PX, backgroundSize: `100% ${HOUR_PX}px` }}
              >
                {placed
                  .filter((a) => a.column === c.key)
                  .map((a) => (
                    <Block
                      key={a.id}
                      a={a}
                      onOpen={() => setOpened(a)}
                      short={a.end - a.start <= 30}
                      style={{
                        top: ((a.start - top) / 60) * HOUR_PX + 3,
                        // 3px of air above and below, so back-to-back visits stay apart
                        height: ((a.end - a.start) / 60) * HOUR_PX - 6,
                      }}
                    />
                  ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {opened && doctors && (
        <AppointmentDialog
          key={opened.id}
          appointment={opened}
          doctors={doctors}
          mine={mine}
          onClose={() => setOpened(null)}
          onChanged={() => {
            setOpened(null);
            setReload((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

function Block(props: {
  a: Appointment;
  short: boolean;
  style: CSSProperties;
  onOpen: () => void;
}) {
  const t = useTranslations('schedule');
  const tStatus = useTranslations('appointmentStatus');
  const { a, short, style, onOpen } = props;
  const visit = a.kind === 'VISIT' && a.patient;
  const name = visit ? a.patient!.fullName : a.note || t('break');
  return (
    <button
      type="button"
      className={`${styles.block} ${visit ? styles[a.status] : styles.break} ${short ? styles.short : ''}`}
      style={style}
      onClick={onOpen}
      title={
        visit
          ? [a.patient!.fullName, a.patient!.phone, tStatus(a.status), a.note]
              .filter(Boolean)
              .join('\n')
          : undefined
      }
    >
      {/* A block of 30 minutes or less has room for one line: the start and the name. */}
      {short ? (
        <strong>
          {formatTime(a.startsAt)} {name}
        </strong>
      ) : (
        <>
          <strong>{name}</strong>
          <span>
            {formatTime(a.startsAt)}–{formatTime(a.endsAt)}
            {visit && a.type && ` · ${a.type.name}`}
          </span>
        </>
      )}
    </button>
  );
}
