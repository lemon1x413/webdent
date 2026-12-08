import { PatientForm } from '@/components/patients/PatientForm';

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PatientForm id={id} />;
}
