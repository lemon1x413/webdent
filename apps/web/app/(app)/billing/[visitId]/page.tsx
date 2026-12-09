import { Invoice } from '@/components/billing/Invoice';

export default async function InvoicePage({ params }: { params: Promise<{ visitId: string }> }) {
  const { visitId } = await params;
  return <Invoice visitId={visitId} />;
}
