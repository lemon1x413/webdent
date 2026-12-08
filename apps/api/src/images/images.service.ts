import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import type { SessionPayload } from '../auth/session';
import { clinicUploadsDir, imagePath } from '../common/uploads';
import { PrismaService } from '../prisma/prisma.service';

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/** The type comes from the first bytes of the file, not from the name or the browser's header. */
function imageType(file: Buffer) {
  if (file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (file.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  return null;
}

@Injectable()
export class ImagesService {
  constructor(private readonly prisma: PrismaService) {}

  /** FR-16: the doctor of the visit attaches a photo or an X-ray, also after the visit ends. */
  async upload(
    session: SessionPayload,
    visitId: string,
    file: Buffer | undefined,
    comment?: string,
  ) {
    if (!file?.length) throw new BadRequestException('Attach a JPEG or PNG file');
    const mimeType = imageType(file);
    if (!mimeType) throw new BadRequestException('Only JPEG and PNG images are accepted');

    const db = this.prisma.forClinic(session.clinicId);
    const visit = await db.visit.findFirst({
      where: { id: visitId },
      include: { appointment: true },
    });
    if (!visit) throw new NotFoundException();
    if (visit.appointment.doctorId !== session.sub) throw new ForbiddenException();

    // The row commits only after the file is on disk; if the commit fails, the file goes too.
    const id = randomUUID();
    const path = imagePath(session.clinicId, id);
    try {
      return await db.$transaction(
        async (tx) => {
          const image = await tx.image.create({
            data: {
              id,
              clinicId: session.clinicId,
              patientId: visit.appointment.patientId!,
              visitId,
              uploadedById: session.sub,
              mimeType,
              size: file.length,
              comment: comment?.trim() || null,
            },
          });
          await mkdir(clinicUploadsDir(session.clinicId), { recursive: true });
          await writeFile(path, file);
          return image;
        },
        { timeout: 30_000 }, // a 20 MB write on a slow disk outlasts Prisma's default 5 s
      );
    } catch (e) {
      await rm(path, { force: true });
      throw e;
    }
  }

  /** Any staff member of the clinic; another clinic's id or a lost file is 404. */
  async open(clinicId: string, id: string) {
    const image = await this.prisma.forClinic(clinicId).image.findFirst({ where: { id } });
    const path = image && imagePath(clinicId, image.id);
    if (!path || !(await stat(path).catch(() => null))) throw new NotFoundException();
    return { image, stream: createReadStream(path) };
  }
}
