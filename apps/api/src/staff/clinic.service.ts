import { Injectable, Logger } from '@nestjs/common';
import { ZipArchive } from 'archiver';
import { existsSync } from 'node:fs';
import type { Writable } from 'node:stream';
import { PrismaService } from '../prisma/prisma.service';
import { imagePath } from '../uploads';

const EXTENSIONS: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png' };

@Injectable()
export class ClinicService {
  private readonly logger = new Logger(ClinicService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** FR-7: streams a ZIP with clinic.json and every image, so the clinic can take its data away. */
  async export(clinicId: string, out: Writable) {
    const db = this.prisma.forClinic(clinicId);
    const [clinic, staff, patients, appointments, visits, services, payments, images] =
      await Promise.all([
        this.prisma.clinic.findUniqueOrThrow({
          where: { id: clinicId },
          select: { id: true, name: true, createdAt: true },
        }),
        db.user.findMany({ omit: { passwordHash: true, tokenVersion: true } }),
        db.patient.findMany(),
        db.appointment.findMany(),
        db.visit.findMany({ include: { services: true } }),
        db.service.findMany(),
        db.payment.findMany(),
        db.image.findMany(),
      ]);
    const data = {
      exportedAt: new Date(),
      clinic,
      staff,
      patients,
      appointments,
      visits,
      services,
      payments,
      images,
    };

    const zip = new ZipArchive({ zlib: { level: 6 } });
    const done = new Promise<void>((resolve, reject) => {
      zip.on('error', reject);
      out.on('finish', resolve);
      out.on('error', reject);
    });
    zip.pipe(out);
    zip.append(JSON.stringify(data, null, 2), { name: 'clinic.json' });
    for (const image of images) {
      const path = imagePath(clinicId, image.id);
      // A lost file must not make the whole export impossible.
      if (!existsSync(path)) {
        this.logger.warn(`Image ${image.id} of clinic ${clinicId} is missing on disk`);
        continue;
      }
      zip.file(path, { name: `images/${image.id}${EXTENSIONS[image.mimeType] ?? ''}` });
    }
    await zip.finalize();
    await done;
  }
}
