import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ZipArchive } from 'archiver';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import type { Writable } from 'node:stream';
import { hashToken, newToken } from '../auth/one-time-token';
import { verifyPassword } from '../auth/password';
import type { SessionPayload } from '../auth/session';
import { requiredEnv } from '../env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { clinicUploadsDir, imagePath } from '../uploads';
import { CancelDeletionDto } from './dto/cancel-deletion.dto';
import { DeleteClinicDto } from './dto/delete-clinic.dto';

export const DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

const EXTENSIONS: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png' };

@Injectable()
export class ClinicService {
  private readonly logger = new Logger(ClinicService.name);

  private readonly webUrl = requiredEnv('WEB_URL');

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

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
    const { token, tokenHash } = newToken();
    // Sent first: without the cancel link the owner could not take the decision back.
    try {
      await this.mail.send(
        owner.email,
        `Клініку «${owner.clinic.name}» буде видалено`,
        `Клініку «${owner.clinic.name}» та всі її дані буде остаточно видалено ` +
          `${deleteAfter.toLocaleDateString('uk-UA')}. До цього вхід до системи заблоковано.

` +
          `Щоб скасувати видалення, перейдіть за посиланням:
` +
          `${this.webUrl}/cancel-deletion?token=${token}`,
      );
    } catch (e) {
      this.logger.error(`Deletion email for clinic ${owner.clinicId} failed`, e);
      throw new ServiceUnavailableException(
        'Could not send the confirmation email, try again later',
      );
    }
    await this.prisma.$transaction([
      this.prisma.oneTimeToken.create({
        data: { userId: owner.id, purpose: 'CANCEL_DELETION', tokenHash, expiresAt: deleteAfter },
      }),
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

  /** Restores the clinic; staff sign in again as before. */
  async cancelDeletion(dto: CancelDeletionDto) {
    await this.prisma.$transaction(async (tx) => {
      const token = await tx.oneTimeToken.findUnique({
        where: { tokenHash: hashToken(dto.token) },
        include: { user: true },
      });
      const used =
        token?.purpose === 'CANCEL_DELETION' &&
        (await tx.oneTimeToken.updateMany({
          where: { id: token.id, usedAt: null, expiresAt: { gt: new Date() } },
          data: { usedAt: new Date() },
        }));
      if (!token || !used || used.count !== 1) {
        throw new BadRequestException('The link is invalid or has expired');
      }
      await tx.clinic.update({
        where: { id: token.user.clinicId, status: 'PENDING_DELETION' },
        data: { status: 'ACTIVE', deleteAfter: null },
      });
    });
  }

  /**
   * FR-7: removes clinics whose 30 days have passed. One DELETE cascades to every row of the
   * clinic, then its image folder goes. Rows go first: a failed file removal leaves only orphan
   * files, never records pointing to missing images.
   * shortcut: runs in every API process, fine for one instance; add a lock when scaling out.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpired() {
    const expired = await this.prisma.clinic.findMany({
      where: { status: 'PENDING_DELETION', deleteAfter: { lte: new Date() } },
      select: { id: true },
    });
    for (const { id } of expired) {
      try {
        await this.prisma.clinic.delete({ where: { id, status: 'PENDING_DELETION' } });
        await rm(clinicUploadsDir(id), { recursive: true, force: true });
        this.logger.log(`Clinic ${id} deleted for good`);
      } catch (e) {
        // One failure must not stop the others; the next run retries what is left.
        this.logger.error(`Purging clinic ${id} failed`, e);
      }
    }
  }
}
