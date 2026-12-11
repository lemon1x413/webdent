'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import styles from './visits.module.css';

/** The states the API accepts (TOOTH_STATES); a healthy tooth is simply left out of the chart. */
const STATES = ['CARIES', 'FILLING', 'CROWN', 'ROOT_CANAL', 'MISSING', 'IMPLANT'] as const;

export type ToothState = (typeof STATES)[number];
export type Chart = Record<string, ToothState>;

// shortcut: only the 32 permanent teeth are drawn; milk teeth (51–85) are accepted by the API but need their own rows
/** FDI rows as the dentist faces the patient: upper 18…11 | 21…28, lower 48…41 | 31…38. */
const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

/**
 * Figma «Doctor Appointment», dental formula (FR-15): pick a state, then click teeth to mark them;
 * clicking a tooth that already has that state makes it healthy again.
 */
export function ToothChart(props: { chart: Chart; onChange?: (chart: Chart) => void }) {
  const t = useTranslations('teeth');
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
      {teeth.map((tooth) => {
        const state = props.chart[tooth];
        const name = state ? t(`states.${state}`) : t('healthy');
        return (
          <button
            key={tooth}
            type="button"
            className={`${styles.tooth} ${state ? styles[state] : ''}`}
            onClick={() => mark(tooth)}
            disabled={!edit}
            aria-label={t('tooth', { number: tooth, state: name.toLowerCase() })}
            title={name}
          >
            {!lower && <span>{tooth}</span>}
            <Tooth lower={lower} />
            {lower && <span>{tooth}</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={styles.chart}>
      {edit && (
        <div className={styles.brushes} role="group" aria-label={t('brushes')}>
          {STATES.map((s) => (
            <button key={s} type="button" aria-pressed={s === brush} onClick={() => setBrush(s)}>
              <i className={`${styles.swatch} ${styles[s]}`} aria-hidden />
              {t(`states.${s}`)}
            </button>
          ))}
        </div>
      )}
      <div className={styles.jaws}>
        {row(UPPER, false)}
        {row(LOWER, true)}
      </div>
      {!edit && !Object.keys(props.chart).length && (
        <p className={styles.muted}>{t('allHealthy')}</p>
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
