import { INestApplication } from '@nestjs/common';
import AdmZip from 'adm-zip';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { clinicUploadsDir, imagePath } from '../src/uploads';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe('GET /api/clinic/export', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  let other: Awaited<ReturnType<typeof registerClinic>>;
  let imageId: string;

  const download = (cookie: string) =>
    request(app.getHttpServer())
      .get('/api/clinic/export')
      .set('Cookie', cookie)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Export');
    other = await registerClinic(app, 'Other');

    const prisma = app.get(PrismaService);
    const { clinicId } = clinic;
    const db = prisma.forClinic(clinicId);
    const owner = await db.user.findFirstOrThrow();
    const patient = await db.patient.create({
      data: { clinicId, fullName: 'Patient', phone: '+380501112233' },
    });
    const service = await db.service.create({ data: { clinicId, name: 'Filling', price: 1800 } });
    const appointment = await db.appointment.create({
      data: {
        clinicId,
        patientId: patient.id,
        doctorId: owner.id,
        startsAt: new Date('2026-12-10T10:00Z'),
        endsAt: new Date('2026-12-10T10:45Z'),
      },
    });
    const visit = await db.visit.create({
      data: {
        clinicId,
        appointmentId: appointment.id,
        total: 1800,
        services: { create: { serviceId: service.id, name: 'Filling', price: 1800 } },
      },
    });
    await db.payment.create({
      data: { clinicId, visitId: visit.id, receivedById: owner.id, amount: 1800, method: 'CASH' },
    });
    const image = await db.image.create({
      data: {
        clinicId,
        patientId: patient.id,
        uploadedById: owner.id,
        mimeType: 'image/png',
        size: PNG.length,
      },
    });
    imageId = image.id;
    mkdirSync(dirname(imagePath(clinicId, imageId)), { recursive: true });
    writeFileSync(imagePath(clinicId, imageId), PNG);
    await prisma.forClinic(other.clinicId).patient.create({
      data: { clinicId: other.clinicId, fullName: 'Foreign', phone: '+380509999999' },
    });
  });

  afterAll(async () => {
    rmSync(clinicUploadsDir(clinic.clinicId), { recursive: true, force: true });
    await deleteClinics(app, clinic.clinicId, other.clinicId);
    await app.close();
  });

  it('gives the owner a ZIP with all clinic data and images, without password hashes', async () => {
    const res = await download(clinic.cookie).expect(200);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="?webdent-export-\d{4}-\d{2}-\d{2}\.zip/,
    );

    const zip = new AdmZip(res.body as Buffer);
    const data = JSON.parse(zip.readAsText('clinic.json'));
    expect(data.clinic).toMatchObject({ id: clinic.clinicId, name: 'Export' });
    expect(data.patients.map((p: { fullName: string }) => p.fullName)).toEqual(['Patient']);
    expect(data.visits[0].services[0]).toMatchObject({ name: 'Filling', price: '1800' });
    expect(data.payments).toHaveLength(1);
    expect(data.staff[0].email).toBe(clinic.email);
    expect(JSON.stringify(data)).not.toMatch(/passwordHash|argon2/);
    expect(zip.readFile(`images/${imageId}.png`)).toEqual(PNG);
  });

  it('is for the owner only', async () => {
    const admin = await request(app.getHttpServer())
      .post('/api/staff')
      .set('Cookie', clinic.cookie)
      .send({
        role: 'ADMIN',
        fullName: 'Admin',
        email: `admin-${clinic.email}`,
        password: PASSWORD,
      })
      .expect(201);
    await download(await login(app, admin.body.email)).expect(403);
  });
});
