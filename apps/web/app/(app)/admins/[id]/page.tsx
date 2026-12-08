import { StaffForm } from '@/components/staff/StaffForm';

export default async function EditAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StaffForm role="ADMIN" id={id} />;
}
