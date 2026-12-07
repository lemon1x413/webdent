import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ZipArchive } from 'archiver';
import { existsSync } from 'node:fs';
import type { Writable } from 'node:stream';
import { verifyPassword } from '../auth/password';
import type { SessionPayload } from '../auth/session';
import { PrismaService } from '../prisma/prisma.service';
import { imagePath } from '../uploads';
import { DeleteClinicDto } from './dto/delete-clinic.dto';

export const DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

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

  /**
   * FR-7: the clinic is deleted for good after 30 days. Until then every session is revoked and
   * sign-in is blocked, but the data stays and the deletion can be cancelled.
   */
  async scheduleDeletion(session: SessionPayload, dto: DeleteClinicDto) {
    const owner = await this.prisma.user.findUniqueOrThrow({
      where: { id: session.sub },
      include: { clinic: true },
    });
    const confirmed =
      (await verifyPassword(owner.passwordHash, dto.password)) &&
      dto.clinicName.trim() === owner.clinic.name;
    if (!confirmed) throw new ForbiddenException('Password or clinic name is incorrect');

    const deleteAfter = new Date(Date.now() + DELETION_GRACE_MS);
    await this.prisma.$transaction([
      this.prisma.clinic.update({
        where: { id: owner.clinicId },
        data: { status: 'PENDING_DELETION', deleteAfter },
      }),
      this.prisma.user.updateMany({
        where: { clinicId: owner.clinicId },
        data: { tokenVersion: { increment: 1 } },
      }),
    ]);
    return { deleteAfter };
  }
}
