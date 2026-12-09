'use client';

import { useState } from 'react';
import styles from './visits.module.css';

/** The states the API accepts (TOOTH_STATES); a healthy tooth is simply left out of the chart. */
export const STATES = {
  CARIES: 'Карієс',
  FILLING: 'Пломба',
  CROWN: 'Коронка',
  ROOT_CANAL: 'Лікований канал',
  MISSING: 'Відсутній',
  IMPLANT: 'Імплант',
} as const;

export type ToothState = keyof typeof STATES;
export type Chart = Record<string, ToothState>;

// shortcut: only the 32 permanent teeth are drawn; milk teeth (51–85) are accepted by the API but need their own rows
/** FDI rows as the dentist faces the patient: upper 18…11 | 21…28, lower 48…41 | 31…38. */
const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

/**
 * Figma «Doctor Appointment», dental formula (FR-13): pick a state, then click teeth to mark them;
 * clicking a tooth that already has that state makes it healthy again.
 */
export function ToothChart(props: { chart: Chart; onChange?: (chart: Chart) => void }) {
  const [brush, setBrush] = useState<ToothState>('CARIES');
  const edit = props.onChange;

  function mark(tooth: number) {
    if (!edit) return;
    const next = { ...props.chart };
    if (next[tooth] === brush) delete next[tooth];
    else next[tooth] = brush;
    edit(next);
  }

  const row = (teeth: number[], lower: boolean) => (
    <div className={styles.teeth}>
      {teeth.map((t) => {
        const state = props.chart[t];
        return (
          <button
            key={t}
            type="button"
            className={`${styles.tooth} ${state ? styles[state] : ''}`}
            onClick={() => mark(t)}
            disabled={!edit}
            aria-label={`Зуб ${t}: ${state ? STATES[state] : 'здоровий'}`}
            title={state ? STATES[state] : 'Здоровий'}
          >
            {!lower && <span>{t}</span>}
            <Tooth lower={lower} />
            {lower && <span>{t}</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={styles.chart}>
      {edit && (
        <div className={styles.brushes} role="group" aria-label="Стан зуба">
          {(Object.keys(STATES) as ToothState[]).map((s) => (
            <button key={s} type="button" aria-pressed={s === brush} onClick={() => setBrush(s)}>
              <i className={`${styles.swatch} ${styles[s]}`} aria-hidden />
              {STATES[s]}
            </button>
          ))}
        </div>
      )}
      <div className={styles.jaws}>
        {row(UPPER, false)}
        {row(LOWER, true)}
      </div>
      {!edit && !Object.keys(props.chart).length && (
        <p className={styles.muted}>Усі зуби здорові.</p>
      )}
    </div>
  );
}

/** A schematic tooth: roots up for the upper jaw, down for the lower one. */
function Tooth({ lower }: { lower: boolean }) {
  return (
    <svg viewBox="0 0 40 60" aria-hidden className={lower ? styles.flip : undefined}>
      <path className={styles.root} d="M9 30 L13 6 Q15 1 17 6 L20 22 L23 6 Q25 1 27 6 L31 30 Z" />
      <path className={styles.crown} d="M6 30 Q5 57 20 57 Q35 57 34 30 Z" />
    </svg>
  );
}
