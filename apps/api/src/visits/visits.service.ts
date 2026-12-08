import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { SessionPayload } from '../auth/session';
import { PrismaService } from '../prisma/prisma.service';
import { lockAppointment } from '../scheduling/lock-appointment';

@Injectable()
export class VisitsService {
  constructor(private readonly prisma: PrismaService) {}

  /** UC-08: the doctor opens the visit of an own appointment; opening it again returns the same visit. */
  async start(session: SessionPayload, appointmentId: string) {
    const db = this.prisma.forClinic(session.clinicId);
    return db.$transaction(async (tx) => {
      const appointment = await lockAppointment(tx, session.clinicId, appointmentId);
      if (!appointment || appointment.doctorId !== session.sub) throw new NotFoundException();
      if (appointment.visit) return appointment.visit;
      if (appointment.kind !== 'VISIT' || appointment.status !== 'SCHEDULED') {
        throw new BadRequestException('Only a scheduled visit can be started');
      }
      return tx.visit.create({ data: { clinicId: session.clinicId, appointmentId } });
    });
  }
}
