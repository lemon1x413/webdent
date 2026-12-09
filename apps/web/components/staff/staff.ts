export type Staff = {
  id: string;
  role: 'ADMIN' | 'DOCTOR';
  fullName: string;
  phone: string | null;
  specialization: string | null;
  email: string;
};

export type StaffRole = Staff['role'];

/** The page names of each role are under staff.ADMIN and staff.DOCTOR in messages/*.json. */
export const STAFF_BASE: Record<StaffRole, string> = { ADMIN: '/admins', DOCTOR: '/doctors' };
