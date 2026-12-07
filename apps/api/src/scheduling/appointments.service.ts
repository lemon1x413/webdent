import { Injectable } from '@nestjs/common';
import type { SessionPayload } from '../auth/session';
import { addDays, clinicTime, weekdayOf } from '../common/clinic-time';
import { PrismaService } from '../prisma/prisma.service';
import { ScheduleQuery } from './dto/appointment.dto';

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Visits and breaks of one Kyiv day or Monday-to-Sunday week; cancelled ones free the grid. */
  async schedule(session: SessionPayload, query: ScheduleQuery) {
    const from =
      query.view === 'week' ? addDays(query.date, 1 - weekdayOf(query.date)) : query.date;
    const to = addDays(from, query.view === 'week' ? 7 : 1);
    const doctorId = session.role === 'DOCTOR' ? session.sub : query.doctorId;
    const appointments = await this.prisma.forClinic(session.clinicId).appointment.findMany({
      where: {
        doctorId,
        status: { not: 'CANCELLED' },
        startsAt: { gte: clinicTime(from), lt: clinicTime(to) },
      },
      orderBy: { startsAt: 'asc' },
      include: {
        patient: { select: { id: true, fullName: true, phone: true } },
        type: { select: { id: true, name: true } },
        doctor: { select: { id: true, fullName: true } },
      },
    });
    return { from, to, appointments };
  }
}
