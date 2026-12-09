import { realDay } from '@/lib/clinic-time';
import { AppointmentForm } from '@/components/schedule/AppointmentForm';

type Search = { date?: string; doctor?: string };

export default async function NewAppointmentPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { date, doctor } = await searchParams;
  return <AppointmentForm date={realDay(date)} doctorId={doctor} />;
}
