import { realDay } from '@/lib/clinic-time';
import { Schedule } from '@/components/schedule/Schedule';
import { scheduleView } from '@/components/schedule/view';

type Search = { date?: string; view?: string; doctor?: string };

export default async function MySchedulePage({ searchParams }: { searchParams: Promise<Search> }) {
  const { date, view, doctor } = await searchParams;
  return <Schedule date={realDay(date)} view={await scheduleView(view)} doctorId={doctor} />;
}
