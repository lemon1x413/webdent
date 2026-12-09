'use client';

import { useTranslations } from 'next-intl';
import { useUser } from '@/lib/session';

export default function HomePage() {
  const t = useTranslations('home');
  const tRole = useTranslations('roles');
  const user = useUser();
  return (
    <>
      <h1>{t('greeting', { name: user.fullName })}</h1>
      <p>{t('signedInAs', { role: tRole(user.role).toLowerCase() })}</p>
    </>
  );
}
