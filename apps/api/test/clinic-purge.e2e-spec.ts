import { INestApplication } from '@nestjs/common';
import { existsSync, rmSync } from 'node:fs';
import { PrismaService } from '../src/prisma/prisma.service';
import { ClinicService } from '../src/staff/clinic.service';
import { clinicUploadsDir } from '../src/common/uploads';
import { createTestApp, deleteClinics, registerClinic, seedClinicData } from './helpers';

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
    // Real data in every clinic: the cascade must get through visits, payments and images.
    for (const id of Object.values(ids)) await seedClinicData(app, id);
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

    const left = (clinicId: string) =>
      Promise.all([
        prisma.clinic.count({ where: { id: clinicId } }),
        prisma.user.count({ where: { clinicId } }),
        prisma.patient.count({ where: { clinicId } }),
        prisma.visit.count({ where: { clinicId } }),
        prisma.payment.count({ where: { clinicId } }),
        prisma.image.count({ where: { clinicId } }),
      ]);
    expect(await left(ids.expired)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(existsSync(clinicUploadsDir(ids.expired))).toBe(false);

    for (const id of [ids.waiting, ids.active]) {
      expect(await left(id)).toEqual([1, 1, 1, 1, 1, 1]);
      expect(existsSync(clinicUploadsDir(id))).toBe(true);
    }
  });
});
