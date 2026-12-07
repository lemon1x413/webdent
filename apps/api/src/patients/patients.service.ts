import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { normalizePhone } from '../common/phone';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePatientDto, SearchPatientsQuery, UpdatePatientDto } from './dto/patient.dto';

// shortcut: search returns the first 50 matches without paging, enough for a small clinic's search box.
const SEARCH_LIMIT = 50;

@Injectable()
export class PatientsService {
  constructor(private readonly prisma: PrismaService) {}

  search(clinicId: string, { search }: SearchPatientsQuery) {
    const text = search?.trim();
    // Part of a number ("050 111") is matched by its digits, wherever they sit in "+380501112233".
    const digits = text && /^[\d\s()+-]+$/.test(text) ? text.replace(/\D/g, '') : '';
    return this.prisma.forClinic(clinicId).patient.findMany({
      where: text
        ? {
            OR: [
              { fullName: { contains: text, mode: 'insensitive' } },
              ...(digits ? [{ phone: { contains: digits } }] : []),
            ],
          }
        : undefined,
      orderBy: { fullName: 'asc' },
      take: SEARCH_LIMIT,
    });
  }

  async get(clinicId: string, id: string) {
    const patient = await this.prisma.forClinic(clinicId).patient.findFirst({ where: { id } });
    if (!patient) throw new NotFoundException();
    return patient;
  }

  create(clinicId: string, dto: CreatePatientDto) {
    return this.uniquePhone(
      clinicId,
      dto.phone,
      this.prisma.forClinic(clinicId).patient.create({
        data: {
          ...this.fields(dto),
          clinicId,
          fullName: dto.fullName.trim(),
          phone: normalizePhone(dto.phone),
        },
      }),
    );
  }

  async update(clinicId: string, id: string, dto: UpdatePatientDto) {
    await this.get(clinicId, id);
    return this.uniquePhone(
      clinicId,
      dto.phone,
      this.prisma.forClinic(clinicId).patient.update({ where: { id }, data: this.fields(dto) }),
    );
  }

  private fields(dto: UpdatePatientDto) {
    return {
      fullName: dto.fullName?.trim(),
      phone: dto.phone ? normalizePhone(dto.phone) : undefined,
      email: dto.email === null ? null : dto.email?.toLowerCase(),
      birthDate:
        dto.birthDate === null ? null : dto.birthDate ? new Date(dto.birthDate) : undefined,
      notes: dto.notes,
    };
  }

  /**
   * UC-05: a second card with the same phone is refused. The answer carries the existing card's
   * id, so the form can offer to open it. The database constraint makes this safe for two
   * administrators saving at once.
   */
  private async uniquePhone<T>(clinicId: string, phone: string | undefined, query: PromiseLike<T>) {
    try {
      return await query;
    } catch (e) {
      if (phone && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const existing = await this.prisma
          .forClinic(clinicId)
          .patient.findFirst({ where: { phone: normalizePhone(phone) }, select: { id: true } });
        throw new ConflictException({
          message: 'A patient with this phone number already exists',
          patientId: existing?.id,
        });
      }
      throw e;
    }
  }
}
