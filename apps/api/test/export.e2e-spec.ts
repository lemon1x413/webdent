import { INestApplication } from '@nestjs/common';
import AdmZip from 'adm-zip';
import { rmSync } from 'node:fs';
import { Writable } from 'node:stream';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { ClinicService } from '../src/staff/clinic.service';
import { clinicUploadsDir } from '../src/common/uploads';
import {
  createTestApp,
  deleteClinics,
  login,
  PASSWORD,
  PNG,
  registerClinic,
  seedClinicData,
} from './helpers';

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

    ({ imageId } = await seedClinicData(app, clinic.clinicId));
    const prisma = app.get(PrismaService);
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
    expect(data.appointmentTypes).toHaveLength(4); // three defaults and Treatment
    expect(data.doctorSchedules).toHaveLength(1);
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

  it('stops instead of hanging when the download is aborted', async () => {
    const aborted = new Writable({
      write(_chunk, _encoding, callback) {
        this.destroy();
        callback();
      },
    });
    await expect(app.get(ClinicService).export(clinic.clinicId, aborted)).rejects.toThrow();
  });
});
