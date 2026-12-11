'use client';

import { KeyRound, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { SECTIONS, SessionContext, type User, canOpen } from '@/lib/session';
import styles from './app.module.css';

/**
 * Frame of every signed-in page. The session cookie is httpOnly, so the only way to know who is
 * signed in is to ask the API; without a session the user goes to /login.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('nav');
  const tRole = useTranslations('roles');
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    // api() itself sends a 401 to /login?next=…; anything else means the server is unreachable.
    api<User>('/auth/me').then(setUser, (e: ApiError) => setError(e.message));
  }, []);

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
  }

  if (!user)
    return error ? (
      <p className={`error ${styles.down}`} role="alert">
        {error}
      </p>
    ) : null;

  return (
    <SessionContext value={user}>
      <div className={styles.shell}>
        <nav className={styles.sidebar} aria-label={t('label')}>
          <Link href="/" className={styles.brand}>
            WebDent
          </Link>
          <ul>
            {SECTIONS.filter((s) => s.roles.includes(user.role)).map(
              ({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className={styles.link}
                    aria-current={path.startsWith(href) ? 'page' : undefined}
                  >
                    <Icon size={18} aria-hidden />
                    {t(label)}
                  </Link>
                </li>
              ),
            )}
          </ul>
          <div className={styles.user}>
            <span className={styles.name}>{user.fullName}</span>
            <span className={styles.role}>{tRole(user.role)}</span>
            <Link className={styles.account} href="/password">
              <KeyRound size={16} aria-hidden />
              {t('password')}
            </Link>
            <button className={styles.logout} onClick={logout}>
              <LogOut size={16} aria-hidden />
              {t('logout')}
            </button>
          </div>
        </nav>
        <main className={styles.main}>
          {/* The API refuses the data anyway; this only spares a page full of errors. */}
          {canOpen(user.role, path) ? children : <p>{t('forbidden')}</p>}
        </main>
      </div>
    </SessionContext>
  );
}
