import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SessionPayload } from '../auth/session';
import { clinicToday } from '../common/clinic-time';
import { MAX_AMOUNT, visitTotal } from '../billing/visit-total';
import { PrismaService } from '../prisma/prisma.service';
import { ClinicTx, lockAppointment } from '../scheduling/lock-appointment';
import { SaveVisitDto } from './dto/visit.dto';
import { checkToothChart } from './tooth-chart';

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
      // A started visit can no longer be moved or cancelled, so a misclick days ahead would lock it.
      if (clinicToday(appointment.startsAt) > clinicToday()) {
        throw new BadRequestException('A visit can be started on its day');
      }
      return tx.visit.create({ data: { clinicId: session.clinicId, appointmentId } });
    });
  }

  /** Every doctor of the clinic reads visits (UC-09); the administrator needs them for the invoice. */
  async get(clinicId: string, id: string) {
    const visit = await this.prisma.forClinic(clinicId).visit.findFirst({
      where: { id },
      include: {
        services: { orderBy: { name: 'asc' } },
        images: {
          select: { id: true, mimeType: true, size: true, comment: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
        appointment: {
          include: {
            patient: { select: { id: true, fullName: true } },
            doctor: { select: { id: true, fullName: true } },
            type: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!visit) throw new NotFoundException();
    return visit;
  }

  async history(clinicId: string, patientId: string) {
    const db = this.prisma.forClinic(clinicId);
    if (!(await db.patient.findFirst({ where: { id: patientId } }))) throw new NotFoundException();
    return db.visit.findMany({
      where: { appointment: { patientId } },
      orderBy: { appointment: { startsAt: 'asc' } },
      include: {
        services: { orderBy: { name: 'asc' } },
        images: {
          select: { id: true, mimeType: true, size: true, comment: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
        appointment: {
          select: {
            startsAt: true,
            endsAt: true,
            doctor: { select: { id: true, fullName: true } },
            type: { select: { id: true, name: true } },
          },
        },
      },
    });
  }

  /**
   * FR-15. A service keeps the name and price it had when it was first added to this visit, so a
   * later change of the price list does not change the bill.
   */
  async save(session: SessionPayload, id: string, dto: SaveVisitDto) {
    checkToothChart(dto.toothChart);
    const ids = dto.services.map((s) => s.serviceId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Each service can appear only once; use the quantity');
    }
    const db = this.prisma.forClinic(session.clinicId);
    await db.$transaction(async (tx) => {
      const visit = await lockOwnVisit(tx, session, id);
      if (visit.completedAt) throw new BadRequestException('A completed visit cannot be changed');

      const old = await tx.visitService.findMany({ where: { visitId: id } });
      const priced = new Map(old.map((s) => [s.serviceId, { name: s.name, price: s.price }]));
      const added = ids.filter((serviceId) => !priced.has(serviceId));
      const services = await tx.service.findMany({ where: { id: { in: added }, hidden: false } });
      if (services.length !== added.length) throw new NotFoundException('Service not found');
      for (const s of services) priced.set(s.id, { name: s.name, price: s.price });

      const lines = dto.services.map((s) => ({
        visitId: id,
        serviceId: s.serviceId,
        quantity: s.quantity,
        ...priced.get(s.serviceId)!,
      }));
      const total = visitTotal(lines);
      if (total.greaterThan(MAX_AMOUNT)) {
        throw new BadRequestException(`The visit total cannot exceed ${MAX_AMOUNT}`);
      }
      await tx.visitService.deleteMany({ where: { visitId: id } });
      await tx.visitService.createMany({ data: lines });
      await tx.visit.update({
        where: { id },
        data: {
          toothChart: dto.toothChart,
          diagnosis: dto.diagnosis?.trim() || null,
          total,
        },
      });
    });
    return this.get(session.clinicId, id);
  }

  async complete(session: SessionPayload, id: string) {
    const db = this.prisma.forClinic(session.clinicId);
    await db.$transaction(async (tx) => {
      const visit = await lockOwnVisit(tx, session, id);
      if (visit.completedAt) return;
      await tx.visit.update({ where: { id }, data: { completedAt: new Date() } });
      await tx.appointment.update({
        where: { id: visit.appointmentId },
        data: { status: 'COMPLETED' },
      });
    });
    return this.get(session.clinicId, id);
  }
}

/** Only the doctor of the appointment writes the visit; the lock orders saves and completion. */
async function lockOwnVisit(tx: ClinicTx, session: SessionPayload, id: string) {
  const found = await tx.visit.findFirst({ where: { id } });
  if (!found) throw new NotFoundException();
  const appointment = await lockAppointment(tx, session.clinicId, found.appointmentId);
  if (appointment?.doctorId !== session.sub) throw new ForbiddenException();
  return appointment.visit!;
}
