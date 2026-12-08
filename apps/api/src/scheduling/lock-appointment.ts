import type { ClinicDb } from '../prisma/prisma.service';

type Tx = Pick<ClinicDb, '$queryRaw' | 'appointment'>;

/**
 * Locks the appointment row until the transaction ends. Starting a visit, cancelling, marking a
 * no-show and moving all lock it first, so two of them at once run one after the other.
 */
export async function lockAppointment(tx: Tx, clinicId: string, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "Appointment" WHERE id = ${id}::uuid AND "clinicId" = ${clinicId}::uuid FOR UPDATE`;
  return tx.appointment.findFirst({ where: { id }, include: { visit: true } });
}
