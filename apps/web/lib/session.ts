import {
  CalendarClock,
  CalendarDays,
  type LucideIcon,
  Receipt,
  Settings,
  ShieldUser,
  Stethoscope,
  Tags,
  Users,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect } from 'react';

export type Role = 'OWNER' | 'ADMIN' | 'DOCTOR';

/** What GET /api/auth/me returns. */
export type User = {
  id: string;
  clinicId: string;
  clinicName: string;
  fullName: string;
  role: Role;
};

export const ROLE_NAMES: Record<Role, string> = {
  OWNER: 'Власник',
  ADMIN: 'Адміністратор',
  DOCTOR: 'Лікар',
};

type Section = { href: string; label: string; icon: LucideIcon; roles: Role[] };

/** Sidebar sections; the roles mirror @Roles on the API routes each page uses. */
export const SECTIONS: Section[] = [
  { href: '/schedule', label: 'Розклад', icon: CalendarDays, roles: ['OWNER', 'ADMIN'] },
  { href: '/my-schedule', label: 'Мій розклад', icon: CalendarClock, roles: ['DOCTOR'] },
  { href: '/patients', label: 'Пацієнти', icon: Users, roles: ['OWNER', 'ADMIN', 'DOCTOR'] },
  { href: '/doctors', label: 'Лікарі', icon: Stethoscope, roles: ['OWNER', 'ADMIN'] },
  { href: '/admins', label: 'Адміністратори', icon: ShieldUser, roles: ['OWNER'] },
  { href: '/billing', label: 'Оплати', icon: Receipt, roles: ['OWNER', 'ADMIN'] },
  { href: '/price-list', label: 'Прайс-лист', icon: Tags, roles: ['OWNER'] },
  { href: '/settings', label: 'Налаштування', icon: Settings, roles: ['OWNER'] },
];

/** A page outside every section (such as the home page) is open to all roles. */
export function canOpen(role: Role, path: string) {
  const section = SECTIONS.find((s) => path === s.href || path.startsWith(`${s.href}/`));
  return !section || section.roles.includes(role);
}

export const SessionContext = createContext<User | null>(null);

/** The signed-in user; only for pages inside the (app) layout, which loads it first. */
export function useUser(): User {
  const user = useContext(SessionContext);
  if (!user) throw new Error('useUser outside the (app) layout');
  return user;
}

/** Login and registration make no sense with a live session: go on to the app instead. */
export function useRedirectIfSignedIn(to: string) {
  const router = useRouter();
  useEffect(() => {
    // Plain fetch: api() would treat the expected 401 as an expired session.
    void fetch('/api/auth/me').then((res) => res.ok && router.replace(to));
  }, [router, to]);
}
