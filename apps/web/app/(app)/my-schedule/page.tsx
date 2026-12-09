import { Schedule } from '@/components/schedule/Schedule';

type Search = { date?: string; view?: string; doctor?: string };

export default async function MySchedulePage({ searchParams }: { searchParams: Promise<Search> }) {
  const { date, view, doctor } = await searchParams;
  return (
    <Schedule
      date={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined}
      view={view === 'week' ? 'week' : 'day'}
      doctorId={doctor}
    />
  );
}
