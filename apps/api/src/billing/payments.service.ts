import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SessionPayload } from '../auth/session';
import { PrismaService } from '../prisma/prisma.service';
import { addDays, clinicTime, clinicToday } from '../common/clinic-time';
import { CreatePaymentDto, PaymentHistoryQuery } from './dto/payment.dto';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** FR-20: payments of a period, newest first, with the patient and who took the money. */
  history(clinicId: string, query: PaymentHistoryQuery) {
    const to = query.to ?? clinicToday();
    const from = query.from ?? addDays(to, -29);
    if (from > to) throw new BadRequestException('from must not be after to');
    return this.prisma.forClinic(clinicId).payment.findMany({
      where: { paidAt: { gte: clinicTime(from), lt: clinicTime(addDays(to, 1)) } },
      orderBy: { paidAt: 'desc' },
      include: {
        receivedBy: { select: { id: true, fullName: true } },
        visit: {
          select: {
            id: true,
            appointment: { select: { patient: { select: { id: true, fullName: true } } } },
          },
        },
      },
    });
  }

  /**
   * UC-10, A11: the payment and the PAID status are written in one transaction. The amount is the
   * visit total, never a number from the client. The status changes only from UNPAID, so a double
   * click or a second administrator gets 409 instead of a second payment (A11a).
   */
  async pay(session: SessionPayload, dto: CreatePaymentDto) {
    const db = this.prisma.forClinic(session.clinicId);
    return db.$transaction(async (tx) => {
      const { count } = await tx.visit.updateMany({
        where: { id: dto.visitId, paymentStatus: 'UNPAID', completedAt: { not: null } },
        data: { paymentStatus: 'PAID' },
      });
      const visit = await tx.visit.findFirst({ where: { id: dto.visitId } });
      if (!visit) throw new NotFoundException();
      if (!count) {
        if (!visit.completedAt) throw new BadRequestException('The visit is still in progress');
        throw new ConflictException('The visit is already paid');
      }
      return tx.payment.create({
        data: {
          clinicId: session.clinicId,
          visitId: visit.id,
          receivedById: session.sub,
          amount: visit.total,
          method: dto.method,
        },
      });
    });
  }
}
