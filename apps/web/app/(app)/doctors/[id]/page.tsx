import { StaffForm } from '@/components/staff/StaffForm';

export default async function EditDoctorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StaffForm role="DOCTOR" id={id} />;
}
