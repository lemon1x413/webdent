import { NotFoundException } from '@nestjs/common';
import type { ClinicDb } from '../prisma/prisma.service';

/** An active doctor of this clinic; another role, a removed doctor or another clinic's id is 404. */
export async function findDoctor(db: ClinicDb, id: string) {
  const doctor = await db.user.findFirst({ where: { id, role: 'DOCTOR', deletedAt: null } });
  if (!doctor) throw new NotFoundException('Doctor not found');
  return doctor;
}
