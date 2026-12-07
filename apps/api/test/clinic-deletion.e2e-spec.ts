import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('POST /api/clinic/deletion', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  let adminEmail: string;

  const requestDeletion = (cookie: string, body: object) =>
    request(app.getHttpServer()).post('/api/clinic/deletion').set('Cookie', cookie).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Closing');
    adminEmail = `admin-${clinic.email}`;
    await request(app.getHttpServer())
      .post('/api/staff')
      .set('Cookie', clinic.cookie)
      .send({ role: 'ADMIN', fullName: 'Admin', email: adminEmail, password: PASSWORD })
      .expect(201);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('needs the owner role, the password and the exact clinic name', async () => {
    const adminCookie = await login(app, adminEmail);
    await requestDeletion(adminCookie, { password: PASSWORD, clinicName: 'Closing' }).expect(403);
    await requestDeletion(clinic.cookie, {
      password: 'wrong-password',
      clinicName: 'Closing',
    }).expect(403);
    await requestDeletion(clinic.cookie, { password: PASSWORD, clinicName: 'closing' }).expect(403);
  });

  it('schedules deletion in 30 days, signs everyone out and blocks sign-in', async () => {
    const adminCookie = await login(app, adminEmail);
    const res = await requestDeletion(clinic.cookie, {
      password: PASSWORD,
      clinicName: 'Closing',
    }).expect(200);

    const days = (new Date(res.body.deleteAfter).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(30, 1);
    const row = await app.get(PrismaService).clinic.findUniqueOrThrow({
      where: { id: clinic.clinicId },
    });
    expect(row.status).toBe('PENDING_DELETION');

    const http = app.getHttpServer();
    await request(http).get('/api/auth/me').set('Cookie', clinic.cookie).expect(401);
    await request(http).get('/api/auth/me').set('Cookie', adminCookie).expect(401);
    await request(http)
      .post('/api/auth/login')
      .send({ email: adminEmail, password: PASSWORD })
      .expect(403);
  });
});
