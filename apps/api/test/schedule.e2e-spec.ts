import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('/api/staff/:id/schedule', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const doctors: { id: string; cookie: string }[] = [];
  let adminId: string;

  const week = [
    { weekday: 1, start: '09:00', end: '18:00' },
    { weekday: 3, start: '12:00', end: '20:00' },
  ];
  const put = (id: string, days: object[], cookie = clinic.cookie) =>
    request(app.getHttpServer())
      .put(`/api/staff/${id}/schedule`)
      .set('Cookie', cookie)
      .send({ days });
  const get = (id: string, cookie = clinic.cookie) =>
    request(app.getHttpServer()).get(`/api/staff/${id}/schedule`).set('Cookie', cookie);

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Schedule');
    for (const role of ['DOCTOR', 'DOCTOR', 'ADMIN']) {
      const email = `${role}-${crypto.randomUUID()}@test.webdent`;
      const res = await request(app.getHttpServer())
        .post('/api/staff')
        .set('Cookie', clinic.cookie)
        .send({ role, fullName: role, email, password: PASSWORD })
        .expect(201);
      if (role === 'ADMIN') adminId = res.body.id;
      else doctors.push({ id: res.body.id, cookie: await login(app, email) });
    }
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('replaces the whole week and reads it back', async () => {
    await put(doctors[0].id, [{ weekday: 5, start: '08:00', end: '12:00' }]).expect(200);
    const res = await put(doctors[0].id, week).expect(200);
    expect(res.body).toEqual(week);
    await get(doctors[0].id).expect(200, week);
  });

  it('rejects broken weeks', async () => {
    const bad = [
      [{ weekday: 8, start: '09:00', end: '18:00' }],
      [{ weekday: 1, start: '18:00', end: '09:00' }],
      [{ weekday: 1, start: '09:10', end: '18:00' }],
      [{ weekday: 1, start: '9:00', end: '18:00' }],
      [week[0], week[0]],
    ];
    for (const days of bad) await put(doctors[0].id, days).expect(400);
    await get(doctors[0].id).expect(200, week);
  });

  it('has working hours for doctors only', () => put(adminId, week).expect(400));

  it('lets a doctor read only the own hours and change none', async () => {
    await get(doctors[0].id, doctors[0].cookie).expect(200, week);
    await get(doctors[1].id, doctors[0].cookie).expect(403);
    await put(doctors[0].id, week, doctors[0].cookie).expect(403);
  });
});
