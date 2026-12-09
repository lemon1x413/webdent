import { ServiceForm } from '@/components/price-list/ServiceForm';

export default async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ServiceForm id={id} />;
}
