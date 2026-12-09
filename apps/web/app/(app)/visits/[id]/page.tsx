import { VisitPage } from '@/components/visits/VisitPage';

export default async function Visit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VisitPage id={id} />;
}
