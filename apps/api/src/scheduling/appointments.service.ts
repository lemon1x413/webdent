import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SessionPayload } from '../auth/session';
import {
  addDays,
  clinicTime,
  SLOT_MINUTES,
  toMinutes,
  toTime,
  weekdayOf,
} from '../common/clinic-time';
import { findDoctor } from '../common/find-doctor';
import { Prisma } from '../generated/prisma/client';
import { ClinicDb, PrismaService } from '../prisma/prisma.service';
import { lockAppointment } from './lock-appointment';
import {
  CancelAppointmentDto,
  CreateAppointmentDto,
  CreateBreakDto,
  RescheduleAppointmentDto,
  ScheduleQuery,
  SlotsQuery,
} from './dto/appointment.dto';

const withPeople = {
  patient: { select: { id: true, fullName: true, phone: true } },
  type: { select: { id: true, name: true } },
  doctor: { select: { id: true, fullName: true } },
} as const;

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
      include: withPeople,
    });
    return { from, to, appointments };
  }

  async slots(clinicId: string, query: SlotsQuery) {
    const db = this.prisma.forClinic(clinicId);
    await findDoctor(db, query.doctorId);
    const type = await findType(db, query.typeId);
    const { doctorId, date } = query;
    return { slots: await freeSlots(db, { doctorId, date, duration: type.durationMinutes }) };
  }

  /**
   * UC-05. The EXCLUDE constraint on Appointment is the real guard against double booking: two
   * administrators who pick the same slot at once both pass the checks here, and one gets 409.
   */
  async book(clinicId: string, dto: CreateAppointmentDto) {
    const db = this.prisma.forClinic(clinicId);
    await findDoctor(db, dto.doctorId);
    const type = await findType(db, dto.typeId);
    if (!(await db.patient.findFirst({ where: { id: dto.patientId } }))) {
      throw new NotFoundException('Patient not found');
    }
    const time = await slotTime(db, dto.doctorId, dto.date, dto.start, type.durationMinutes);
    // No `include` here: with it a failed insert makes adapter-pg overlap queries (pg@9 rejects that).
    const slot = { doctorId: dto.doctorId, date: dto.date, duration: type.durationMinutes };
    return withFreshSlots(db, slot, () =>
      db.appointment.create({
        data: {
          clinicId,
          patientId: dto.patientId,
          doctorId: dto.doctorId,
          typeId: type.id,
          ...time,
          note: dto.note?.trim() || null,
        },
      }),
    );
  }

  /** UC-06. The visit keeps its length: a later change of the type duration does not touch it. */
  async reschedule(clinicId: string, id: string, dto: RescheduleAppointmentDto) {
    const db = this.prisma.forClinic(clinicId);
    const current = await db.appointment.findFirst({ where: { id } });
    if (!current) throw new NotFoundException();
    const doctorId = dto.doctorId ?? current.doctorId;
    if (dto.doctorId) await findDoctor(db, doctorId);
    const duration = (current.endsAt.getTime() - current.startsAt.getTime()) / 60_000;
    const time = await slotTime(db, doctorId, dto.date, dto.start, duration);
    return withFreshSlots(db, { doctorId, date: dto.date, duration, exceptId: id }, () =>
      db.$transaction(async (tx) => {
        const locked = await lockAppointment(tx, clinicId, id);
        if (locked?.kind !== 'VISIT' || locked.status !== 'SCHEDULED' || locked.visit) {
          throw new BadRequestException('Only a scheduled visit that has not started can be moved');
        }
        return tx.appointment.update({ where: { id }, data: { doctorId, ...time } });
      }),
    );
  }

  /** UC-07. CANCELLED takes the row out of the EXCLUDE constraint, so the slot is free again. Breaks go the same way. */
  async cancel(clinicId: string, id: string, dto: CancelAppointmentDto) {
    const db = this.prisma.forClinic(clinicId);
    return db.$transaction(async (tx) => {
      const current = await lockAppointment(tx, clinicId, id);
      if (!current) throw new NotFoundException();
      const { visit, ...appointment } = current;
      if (appointment.status === 'CANCELLED') return appointment;
      if (appointment.status !== 'SCHEDULED' || visit) {
        throw new BadRequestException('A visit that has started or ended cannot be cancelled');
      }
      const reason = dto.reason?.trim();
      if (appointment.kind === 'VISIT' && !reason) {
        throw new BadRequestException('Give the reason for cancelling a visit');
      }
      return tx.appointment.update({
        where: { id },
        data: { status: 'CANCELLED', cancelReason: reason || null },
      });
    });
  }

  /** UC-08 extension: the doctor marks that the patient did not come. */
  async markNoShow(session: SessionPayload, id: string) {
    const db = this.prisma.forClinic(session.clinicId);
    return db.$transaction(async (tx) => {
      const current = await lockAppointment(tx, session.clinicId, id);
      if (!current || current.doctorId !== session.sub) throw new NotFoundException();
      const { visit, ...appointment } = current;
      if (appointment.status === 'NO_SHOW') return appointment;
      if (appointment.kind !== 'VISIT' || appointment.status !== 'SCHEDULED' || visit) {
        throw new BadRequestException(
          'Only a scheduled visit that has not started can be a no-show',
        );
      }
      if (appointment.startsAt > new Date()) {
        throw new BadRequestException('The visit has not begun yet');
      }
      return tx.appointment.update({ where: { id }, data: { status: 'NO_SHOW' } });
    });
  }

  /** A break blocks the doctor's time without a patient; the same EXCLUDE keeps it from overlapping. */
  async addBreak(clinicId: string, dto: CreateBreakDto) {
    const db = this.prisma.forClinic(clinicId);
    await findDoctor(db, dto.doctorId);
    const start = toMinutes(dto.start);
    const end = toMinutes(dto.end);
    if (start % SLOT_MINUTES || end % SLOT_MINUTES || start >= end) {
      throw new BadRequestException('A break follows the 15-minute grid and ends after it starts');
    }
    const startsAt = clinicTime(dto.date, start);
    if (startsAt <= new Date()) throw new BadRequestException('The start is in the past');
    try {
      return await db.appointment.create({
        data: {
          clinicId,
          kind: 'BREAK',
          doctorId: dto.doctorId,
          startsAt,
          endsAt: clinicTime(dto.date, end),
          note: dto.note?.trim() || null,
        },
      });
    } catch (e) {
      if (isOverlap(e)) throw new ConflictException('The doctor has appointments at this time');
      throw e;
    }
  }
}

/** Checks a start against the grid, the doctor's working hours and the clock. */
async function slotTime(
  db: ClinicDb,
  doctorId: string,
  date: string,
  startTime: string,
  duration: number,
) {
  const start = toMinutes(startTime);
  const end = start + duration;
  const hours = await db.doctorSchedule.findFirst({
    where: { doctorId, weekday: weekdayOf(date) },
  });
  if (start % SLOT_MINUTES || !hours || start < hours.startMinute || end > hours.endMinute) {
    throw new BadRequestException('The start is not a slot of the doctor working hours');
  }
  const startsAt = clinicTime(date, start);
  if (startsAt <= new Date()) throw new BadRequestException('The start is in the past');
  return { startsAt, endsAt: clinicTime(date, end) };
}

/** Runs the write; on an overlap answers 409 with the fresh free slots (ПЗ 3.2). */
async function withFreshSlots<T>(db: ClinicDb, slot: SlotSearch, write: () => Promise<T>) {
  try {
    return await write();
  } catch (e) {
    if (!isOverlap(e)) throw e;
    throw new ConflictException({
      message: 'The doctor is already busy at this time',
      slots: await freeSlots(db, slot),
    });
  }
}

interface SlotSearch {
  doctorId: string;
  date: string;
  duration: number;
  /** The visit being moved: its current time counts as free. */
  exceptId?: string;
}

/** Starts ("HH:MM") on the 15-minute grid where the whole visit fits the working hours and nothing else. */
async function freeSlots(db: ClinicDb, { doctorId, date, duration, exceptId }: SlotSearch) {
  const hours = await db.doctorSchedule.findFirst({
    where: { doctorId, weekday: weekdayOf(date) },
  });
  if (!hours) return [];
  const busy = await db.appointment.findMany({
    where: {
      doctorId,
      id: { not: exceptId },
      status: { not: 'CANCELLED' },
      startsAt: { lt: clinicTime(date, hours.endMinute) },
      endsAt: { gt: clinicTime(date, hours.startMinute) },
    },
    select: { startsAt: true, endsAt: true },
  });
  const now = new Date();
  const slots: string[] = [];
  for (let m = hours.startMinute; m + duration <= hours.endMinute; m += SLOT_MINUTES) {
    const s = clinicTime(date, m);
    const e = clinicTime(date, m + duration);
    if (s > now && !busy.some((b) => b.startsAt < e && b.endsAt > s)) slots.push(toTime(m));
  }
  return slots;
}

/** Hidden types stay on old appointments but take no new ones. */
async function findType(db: ClinicDb, id: string) {
  const type = await db.appointmentType.findFirst({ where: { id, hidden: false } });
  if (!type) throw new NotFoundException('Appointment type not found');
  return type;
}

/** Postgres 23P01 from the Appointment_no_overlap constraint; Prisma 7 wraps it as P2039. */
function isOverlap(e: unknown) {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    (e.meta as { driverAdapterError?: { cause?: { originalCode?: string } } })?.driverAdapterError
      ?.cause?.originalCode === '23P01'
  );
}
