/** What /api/patients returns. */
export type Patient = {
  id: string;
  fullName: string;
  /** Stored as +380501112233. */
  phone: string;
  email: string | null;
  /** ISO date at midnight UTC, e.g. "1990-05-17T00:00:00.000Z". */
  birthDate: string | null;
  notes: string | null;
};

/** One entry of GET /api/patients/:id/history. */
export type HistoryVisit = {
  id: string;
  total: string;
  paymentStatus: 'UNPAID' | 'PAID';
  completedAt: string | null;
  appointment: {
    startsAt: string;
    doctor: { fullName: string };
    type: { name: string } | null;
  };
};
