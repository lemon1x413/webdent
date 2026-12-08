import type { ReactNode } from 'react';
import styles from './auth.module.css';

/** Shared frame of the sign-in screens (Figma «Authorization», «Admin registration»). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={`card ${styles.card}`}>
        <header className={styles.brand}>
          <svg className={styles.logo} viewBox="0 0 24 24" aria-hidden>
            <path d="M7 3c-2.5 0-4 2-4 4.5 0 2.2.9 3.6 1.6 5 .7 1.6.9 3.5 1.3 5.6.3 1.6.8 2.9 1.8 2.9 1.2 0 1.5-1.6 1.8-3.4.3-1.6.6-3.1 2.5-3.1s2.2 1.5 2.5 3.1c.3 1.8.6 3.4 1.8 3.4 1 0 1.5-1.3 1.8-2.9.4-2.1.6-4 1.3-5.6.7-1.4 1.6-2.8 1.6-5C21 5 19.5 3 17 3c-1.9 0-3 1-5 1S8.9 3 7 3z" />
          </svg>
          <h1>WebDent</h1>
          <p>Система для стоматологічного кабінету</p>
        </header>
        {children}
      </div>
    </main>
  );
}
