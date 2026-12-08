import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto, SearchServicesQuery, UpdateServiceDto } from './dto/price-list.dto';

@Injectable()
export class PriceListService {
  constructor(private readonly prisma: PrismaService) {}

  /** Hidden services are listed too, marked: the owner can bring them back, the visit form skips them. */
  list(clinicId: string, { search }: SearchServicesQuery) {
    return this.prisma.forClinic(clinicId).service.findMany({
      where: search ? { name: { contains: search.trim(), mode: 'insensitive' } } : {},
      orderBy: { name: 'asc' },
    });
  }

  create(clinicId: string, dto: CreateServiceDto) {
    return this.prisma.forClinic(clinicId).service.create({
      data: {
        clinicId,
        name: dto.name.trim(),
        price: dto.price,
        description: dto.description?.trim() || null,
      },
    });
  }

  /** A new price applies to new visits; visits already keep their own copy (FR-19). */
  async update(clinicId: string, id: string, dto: UpdateServiceDto) {
    const db = this.prisma.forClinic(clinicId);
    if (!(await db.service.findFirst({ where: { id } }))) throw new NotFoundException();
    return db.service.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        price: dto.price,
        description: dto.description === undefined ? undefined : dto.description?.trim() || null,
        hidden: dto.hidden,
      },
    });
  }

  /** UC-11: a service used in visits is hidden, so their bills keep it; an unused one is deleted. */
  async remove(clinicId: string, id: string) {
    const db = this.prisma.forClinic(clinicId);
    if (!(await db.service.findFirst({ where: { id } }))) throw new NotFoundException();
    const hide = () => db.service.update({ where: { id }, data: { hidden: true } });
    if (await db.visitService.count({ where: { serviceId: id } })) return void (await hide());
    try {
      await db.service.delete({ where: { id } });
    } catch (e) {
      // A doctor added it to a visit after the count: hide it after all.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003')) throw e;
      await hide();
    }
  }
}
