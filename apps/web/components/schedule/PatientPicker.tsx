'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useId, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import type { Patient } from '../patients/patient';
import styles from './schedule.module.css';

const label = (p: Patient) => `${p.fullName}, ${p.phone}`;

/**
 * One field to find and pick a patient (ARIA combobox): typing searches by name or phone, the
 * matches drop down under it, a click or Enter picks one. Typing again drops the pick.
 */
export function PatientPicker(props: { onChange: (patientId: string) => void }) {
  const t = useTranslations('schedule');
  const inputId = useId();
  const listId = useId();
  const [text, setText] = useState('');
  const [found, setFound] = useState<Patient[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    // The API searches (by digits of the phone too); wait for a pause in typing.
    const timer = setTimeout(() => {
      const query = text.trim() ? `?search=${encodeURIComponent(text.trim())}` : '';
      api<Patient[]>(`/patients${query}`).then(
        (all) => {
          setFound(all.slice(0, 8));
          setActive(0);
          setError('');
        },
        (e: ApiError) => setError(e.message),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [text, open]);

  function pick(p: Patient) {
    setText(label(p));
    setOpen(false);
    props.onChange(p.id);
  }

  function keys(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') return setOpen(false);
    if (!open || !found?.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + found.length) % found.length);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // pick, not submit the form
      pick(found[active]);
    }
  }

  return (
    <div className={styles.field}>
      <label htmlFor={inputId}>{t('patient')}</label>
      <div className={styles.picker}>
        <Search size={18} aria-hidden />
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && found?.length ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder={t('patientPlaceholder')}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            props.onChange('');
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={keys}
        />
        {open && found && (
          <ul id={listId} role="listbox" className={styles.options}>
            {found.map((p, i) => (
              <li
                key={p.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // mousedown, not click: the input's blur would close the list before a click lands
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(p);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <strong>{p.fullName}</strong>
                <span>{p.phone}</span>
              </li>
            ))}
            {!found.length && <li className={styles.noOptions}>{t('nobodyFound')}</li>}
          </ul>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <span className={styles.hint}>
        {t('notListed')} <Link href="/patients/new">{t('addPatient')}</Link>
      </span>
    </div>
  );
}
