import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SLOT_MINUTES } from '../common/clinic-time';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAppointmentTypeDto, UpdateAppointmentTypeDto } from './dto/appointment-type.dto';

@Injectable()
export class AppointmentTypesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Hidden types are listed too: the settings page shows them, the booking form skips them. */
  list(clinicId: string) {
    return this.prisma.forClinic(clinicId).appointmentType.findMany({ orderBy: { name: 'asc' } });
  }

  create(clinicId: string, dto: CreateAppointmentTypeDto) {
    checkGrid(dto.durationMinutes);
    return this.prisma.forClinic(clinicId).appointmentType.create({
      data: { clinicId, name: dto.name.trim(), durationMinutes: dto.durationMinutes },
    });
  }

  /** A new duration applies to new bookings only; booked times stay as they are. */
  async update(clinicId: string, id: string, dto: UpdateAppointmentTypeDto) {
    checkGrid(dto.durationMinutes);
    const db = this.prisma.forClinic(clinicId);
    if (!(await db.appointmentType.findFirst({ where: { id } }))) throw new NotFoundException();
    return db.appointmentType.update({
      where: { id },
      data: { name: dto.name?.trim(), durationMinutes: dto.durationMinutes, hidden: dto.hidden },
    });
  }
}

function checkGrid(minutes: number | undefined) {
  if (minutes !== undefined && minutes % SLOT_MINUTES) {
    throw new BadRequestException('Duration follows the 15-minute grid');
  }
}
