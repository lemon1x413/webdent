import type { LucideIcon } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';
import styles from './Field.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: LucideIcon;
  hint?: string;
};

/** A labelled input with an optional leading icon, as in the Figma forms. */
export function Field({ label, icon: Icon, hint, ...input }: Props) {
  return (
    <label className={styles.field}>
      {label}
      <span className={styles.control}>
        {Icon && <Icon className={styles.icon} size={18} aria-hidden />}
        <input {...input} className={Icon ? styles.withIcon : undefined} />
      </span>
      {hint && <span className={styles.hint}>{hint}</span>}
    </label>
  );
}
