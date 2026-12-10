import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('/api/appointment-types', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  let adminCookie: string;

  const post = (body: object, cookie = clinic.cookie) =>
    request(app.getHttpServer()).post('/api/appointment-types').set('Cookie', cookie).send(body);
  const list = (cookie = clinic.cookie) =>
    request(app.getHttpServer()).get('/api/appointment-types').set('Cookie', cookie).expect(200);

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Types');
    const email = `admin-${clinic.email}`;
    await request(app.getHttpServer())
      .post('/api/staff')
      .set('Cookie', clinic.cookie)
      .send({ role: 'ADMIN', fullName: 'Admin', email, password: PASSWORD })
      .expect(201);
    adminCookie = await login(app, email);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('lets the owner add, rename and hide a type, and everyone read the list', async () => {
    const created = await post({ name: ' Консультація ', durationMinutes: 30 }).expect(201);
    expect(created.body).toMatchObject({
      name: 'Консультація',
      durationMinutes: 30,
      hidden: false,
    });

    await request(app.getHttpServer())
      .patch(`/api/appointment-types/${created.body.id}`)
      .set('Cookie', clinic.cookie)
      .send({ durationMinutes: 45, hidden: true })
      .expect(200);

    const res = await list(adminCookie);
    expect(res.body).toContainEqual(
      expect.objectContaining({ id: created.body.id, durationMinutes: 45, hidden: true }),
    );
  });

  it('rejects durations off the 15-minute grid or out of range', async () => {
    for (const durationMinutes of [20, 0, 495, 30.5]) {
      await post({ name: 'Bad', durationMinutes }).expect(400);
    }
    await post({ name: '', durationMinutes: 30 }).expect(400);
    await post({ name: '   ', durationMinutes: 30 }).expect(400);
  });

  it('keeps the list for the owner only', async () => {
    await post({ name: 'By admin', durationMinutes: 30 }, adminCookie).expect(403);
  });

  it('answers 404 for an unknown type', async () => {
    await request(app.getHttpServer())
      .patch(`/api/appointment-types/${crypto.randomUUID()}`)
      .set('Cookie', clinic.cookie)
      .send({ hidden: true })
      .expect(404);
  });
});
