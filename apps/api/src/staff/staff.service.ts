import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hashPassword } from '../auth/password';
import type { SessionPayload } from '../auth/session';
import { Prisma, Role, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto, ListStaffQuery, UpdateStaffDto } from './dto/staff.dto';

/** FR-5: the owner manages administrators and doctors, an administrator manages doctors. */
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
          email: dto.email.toLowerCase(),
          passwordHash: await hashPassword(dto.password),
        },
      }),
    );
    return publicStaff(user);
  }

  async update(session: SessionPayload, id: string, dto: UpdateStaffDto) {
    await this.findManaged(session, id);
    const user = await uniqueEmail(
      this.prisma.forClinic(session.clinicId).user.update({
        where: { id },
        data: {
          fullName: dto.fullName?.trim(),
          phone: dto.phone,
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
    await this.prisma.forClinic(session.clinicId).user.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        email: `deleted-${id}@webdent.invalid`,
        tokenVersion: { increment: 1 },
      },
    });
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

async function uniqueEmail(query: Promise<User>) {
  try {
    return await query;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException('Email is already registered');
    }
    throw e;
  }
}

function publicStaff(user: User) {
  const { id, role, fullName, phone, email } = user;
  return { id, role, fullName, phone, email };
}
