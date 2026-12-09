import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hashPassword } from '../auth/password';
import type { SessionPayload } from '../auth/session';
import { Role, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { uniqueEmail } from '../common/unique-email';
import { SLOT_MINUTES, toMinutes, toTime } from '../common/clinic-time';
import { findDoctor } from '../common/find-doctor';
import { SetScheduleDto } from './dto/schedule.dto';
import { CreateStaffDto, ListStaffQuery, UpdateStaffDto } from './dto/staff.dto';

const MANAGES: Record<Role, Role[]> = { OWNER: ['ADMIN', 'DOCTOR'], ADMIN: ['DOCTOR'], DOCTOR: [] };

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  async list(session: SessionPayload, query: ListStaffQuery) {
    const users = await this.prisma.forClinic(session.clinicId).user.findMany({
      where: {
        deletedAt: null,
        role: query.role,
        fullName: query.search ? { contains: query.search, mode: 'insensitive' } : undefined,
      },
      orderBy: { fullName: 'asc' },
    });
    return users.map(publicStaff);
  }

  async create(session: SessionPayload, dto: CreateStaffDto) {
    this.assertManages(session, dto.role);
    const user = await uniqueEmail(
      this.prisma.forClinic(session.clinicId).user.create({
        data: {
          clinicId: session.clinicId,
          role: dto.role,
          fullName: dto.fullName.trim(),
          phone: dto.phone,
          specialization: dto.role === 'DOCTOR' ? specialization(dto.specialization) : null,
          email: dto.email.toLowerCase(),
          passwordHash: await hashPassword(dto.password),
        },
      }),
    );
    return publicStaff(user);
  }

  async update(session: SessionPayload, id: string, dto: UpdateStaffDto) {
    const { role } = await this.findManaged(session, id);
    const user = await uniqueEmail(
      this.prisma.forClinic(session.clinicId).user.update({
        where: { id },
        data: {
          fullName: dto.fullName?.trim(),
          phone: dto.phone,
          specialization: role === 'DOCTOR' ? specialization(dto.specialization) : undefined,
          email: dto.email?.toLowerCase(),
          // A password set by the manager signs the person out everywhere.
          ...(dto.password && {
            passwordHash: await hashPassword(dto.password),
            tokenVersion: { increment: 1 },
          }),
        },
      }),
    );
    return publicStaff(user);
  }

  /**
   * Soft delete: visits and payments keep pointing to the person. The email is replaced so the
   * address can be registered again, and tokenVersion signs the person out at once.
   */
  async remove(session: SessionPayload, id: string) {
    await this.findManaged(session, id);
    const db = this.prisma.forClinic(session.clinicId);
    // Only the doctor of a visit can complete it, so a removed doctor would leave it unpaid forever.
    if (await db.visit.count({ where: { completedAt: null, appointment: { doctorId: id } } })) {
      throw new ConflictException('The doctor has visits in progress; complete them first');
    }
    // The schedule shows only active doctors, so bookings left behind would vanish from sight.
    const upcoming = await db.appointment.count({
      where: { doctorId: id, kind: 'VISIT', status: 'SCHEDULED', endsAt: { gt: new Date() } },
    });
    if (upcoming) {
      throw new ConflictException(
        'The doctor has upcoming appointments; move or cancel them first',
      );
    }
    await db.user.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        email: `deleted-${id}@webdent.invalid`,
        tokenVersion: { increment: 1 },
      },
    });
  }

  async getSchedule(session: SessionPayload, doctorId: string) {
    if (session.role === 'DOCTOR' && session.sub !== doctorId) throw new ForbiddenException();
    await findDoctor(this.prisma.forClinic(session.clinicId), doctorId);
    const days = await this.prisma.forClinic(session.clinicId).doctorSchedule.findMany({
      where: { doctorId },
      orderBy: { weekday: 'asc' },
    });
    return days.map((d) => ({
      weekday: d.weekday,
      start: toTime(d.startMinute),
      end: toTime(d.endMinute),
    }));
  }

  /** Replaces the whole week (PUT): sending the same week twice gives the same result. */
  async setSchedule(session: SessionPayload, doctorId: string, dto: SetScheduleDto) {
    await this.findManaged(session, doctorId);
    await findDoctor(this.prisma.forClinic(session.clinicId), doctorId);
    const days = dto.days.map((d) => ({
      weekday: d.weekday,
      startMinute: toMinutes(d.start),
      endMinute: toMinutes(d.end),
    }));
    if (new Set(days.map((d) => d.weekday)).size !== days.length) {
      throw new BadRequestException('Each weekday can appear only once');
    }
    for (const d of days) {
      if (d.startMinute >= d.endMinute)
        throw new BadRequestException('A day must end after it starts');
      if (d.startMinute % SLOT_MINUTES || d.endMinute % SLOT_MINUTES) {
        throw new BadRequestException('Working hours follow the 15-minute grid');
      }
    }
    const db = this.prisma.forClinic(session.clinicId);
    await this.prisma.$transaction([
      db.doctorSchedule.deleteMany({ where: { doctorId } }),
      db.doctorSchedule.createMany({
        data: days.map((d) => ({ ...d, clinicId: session.clinicId, doctorId })),
      }),
    ]);
    return this.getSchedule(session, doctorId);
  }

  private async findManaged(session: SessionPayload, id: string) {
    const user = await this.prisma
      .forClinic(session.clinicId)
      .user.findFirst({ where: { id, deletedAt: null } });
    if (!user) throw new NotFoundException();
    this.assertManages(session, user.role);
    return user;
  }

  private assertManages(session: SessionPayload, role: Role) {
    if (!MANAGES[session.role].includes(role)) throw new ForbiddenException();
  }
}

function publicStaff(user: User) {
  const { id, role, fullName, phone, specialization, email } = user;
  return { id, role, fullName, phone, specialization, email };
}

/** An empty string clears the field; undefined leaves it as it is. */
function specialization(value: string | undefined) {
  return value === undefined ? undefined : value.trim() || null;
}
