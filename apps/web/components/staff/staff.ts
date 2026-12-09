export type Staff = {
  id: string;
  role: 'ADMIN' | 'DOCTOR';
  fullName: string;
  phone: string | null;
  specialization: string | null;
  email: string;
};

export type StaffRole = Staff['role'];

export const STAFF_PAGES: Record<
  StaffRole,
  { base: string; title: string; one: string; add: string }
> = {
  ADMIN: {
    base: '/admins',
    title: 'Адміністратори',
    one: 'адміністратора',
    add: 'Додати адміністратора',
  },
  DOCTOR: { base: '/doctors', title: 'Лікарі', one: 'лікаря', add: 'Додати лікаря' },
};
