import { INestApplication } from '@nestjs/common';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { PrismaService } from '../src/prisma/prisma.service';
import { ClinicService } from '../src/staff/clinic.service';
import { clinicUploadsDir, imagePath } from '../src/uploads';
import { createTestApp, deleteClinics, registerClinic } from './helpers';

describe('ClinicService.purgeExpired', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const ids: Record<'expired' | 'waiting' | 'active', string> = {
    expired: '',
    waiting: '',
    active: '',
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    for (const key of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[key] = (await registerClinic(app, key)).clinicId;
    }
    const day = 86_400_000;
    await prisma.clinic.update({
      where: { id: ids.expired },
      data: { status: 'PENDING_DELETION', deleteAfter: new Date(Date.now() - day) },
    });
    await prisma.clinic.update({
      where: { id: ids.waiting },
      data: { status: 'PENDING_DELETION', deleteAfter: new Date(Date.now() + day) },
    });
    for (const id of Object.values(ids)) {
      mkdirSync(clinicUploadsDir(id), { recursive: true });
      writeFileSync(imagePath(id, 'file'), 'x');
    }
  });

  afterAll(async () => {
    await deleteClinics(app, ...Object.values(ids));
    for (const id of Object.values(ids)) {
      rmSync(clinicUploadsDir(id), { recursive: true, force: true });
    }
    await app.close();
  });

  it('deletes only clinics past their grace period, with staff and image files', async () => {
    await app.get(ClinicService).purgeExpired();

    expect(await prisma.clinic.findUnique({ where: { id: ids.expired } })).toBeNull();
    expect(await prisma.user.count({ where: { clinicId: ids.expired } })).toBe(0);
    expect(existsSync(clinicUploadsDir(ids.expired))).toBe(false);

    for (const id of [ids.waiting, ids.active]) {
      expect(await prisma.clinic.findUnique({ where: { id } })).not.toBeNull();
      expect(existsSync(imagePath(id, 'file'))).toBe(true);
    }
  });
});
