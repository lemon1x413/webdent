import { AppointmentForm } from '@/components/schedule/AppointmentForm';

type Search = { date?: string; doctor?: string };

export default async function NewAppointmentPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { date, doctor } = await searchParams;
  return (
    <AppointmentForm
      date={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined}
      doctorId={doctor}
    />
  );
}
