import type { ClinicDb } from '../prisma/prisma.service';

/** The clinic client inside an interactive transaction, as far as these helpers use it. */
export type ClinicTx = Pick<ClinicDb, '$queryRaw' | 'appointment' | 'visit'>;

/**
 * Locks the appointment row until the transaction ends. Starting a visit, cancelling, marking a
 * no-show and moving all lock it first, so two of them at once run one after the other.
 */
export async function lockAppointment(tx: ClinicTx, clinicId: string, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "Appointment" WHERE id = ${id}::uuid AND "clinicId" = ${clinicId}::uuid FOR UPDATE`;
  return tx.appointment.findFirst({ where: { id }, include: { visit: true } });
}
