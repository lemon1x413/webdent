import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  /** UC-10: completed visits waiting for payment, oldest first. */
  unpaid(clinicId: string) {
    return this.prisma.forClinic(clinicId).visit.findMany({
      where: { paymentStatus: 'UNPAID', completedAt: { not: null } },
      orderBy: { completedAt: 'asc' },
      select: {
        id: true,
        total: true,
        completedAt: true,
        appointment: {
          select: {
            startsAt: true,
            patient: { select: { id: true, fullName: true, phone: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        },
      },
    });
  }

  /** FR-19, UC-10 "Сформувати рахунок": the lines of a completed visit and the sum to pay. */
  async get(clinicId: string, visitId: string) {
    const visit = await this.prisma.forClinic(clinicId).visit.findFirst({
      where: { id: visitId },
      include: {
        services: { orderBy: { name: 'asc' } },
        appointment: {
          select: {
            startsAt: true,
            patient: { select: { id: true, fullName: true, phone: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        },
      },
    });
    if (!visit) throw new NotFoundException();
    if (!visit.completedAt) throw new BadRequestException('The visit is still in progress');
    const { appointment, services } = visit;
    return {
      visitId: visit.id,
      startsAt: appointment.startsAt,
      completedAt: visit.completedAt,
      patient: appointment.patient,
      doctor: appointment.doctor,
      lines: services.map((s) => ({
        name: s.name,
        price: s.price,
        quantity: s.quantity,
        sum: s.price.times(s.quantity),
      })),
      total: visit.total,
      paymentStatus: visit.paymentStatus,
    };
  }
}
