'use client';

import { ROLE_NAMES, useUser } from '@/lib/session';

export default function HomePage() {
  const user = useUser();
  return (
    <>
      <h1>Вітаємо, {user.fullName}</h1>
      <p>Ви увійшли як {ROLE_NAMES[user.role].toLowerCase()}. Оберіть розділ у меню ліворуч.</p>
    </>
  );
}
