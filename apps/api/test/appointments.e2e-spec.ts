import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { clinicTime } from '../src/common/clinic-time';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('GET /api/appointments', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const doctors: { id: string; cookie: string }[] = [];

  const schedule = (query: object, cookie = clinic.cookie) =>
    request(app.getHttpServer()).get('/api/appointments').query(query).set('Cookie', cookie);
  const startTimes = (body: { appointments: { startsAt: string }[] }) =>
    body.appointments.map((a) => a.startsAt);

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Appointments');
    for (const name of ['Doctor 1', 'Doctor 2']) {
      const email = `${crypto.randomUUID()}@test.webdent`;
      const res = await request(app.getHttpServer())
        .post('/api/staff')
        .set('Cookie', clinic.cookie)
        .send({ role: 'DOCTOR', fullName: name, email, password: PASSWORD })
        .expect(201);
      doctors.push({ id: res.body.id, cookie: await login(app, email) });
    }

    const { clinicId } = clinic;
    const db = app.get(PrismaService).forClinic(clinicId);
    const patient = await db.patient.create({
      data: { clinicId, fullName: 'Patient', phone: '+380501112233' },
    });
    const at = (doctor: number, date: string, hour: number, extra = {}) =>
      db.appointment.create({
        data: {
          clinicId,
          patientId: patient.id,
          doctorId: doctors[doctor].id,
          startsAt: clinicTime(date, hour * 60),
          endsAt: clinicTime(date, hour * 60 + 30),
          ...extra,
        },
      });
    // Week of Mon 2026-12-07 .. Sun 2026-12-13.
    await at(0, '2026-12-07', 0); // 00:00 Kyiv is still Dec 6 in UTC
    await at(0, '2026-12-09', 9);
    await at(1, '2026-12-09', 10);
    await at(0, '2026-12-09', 11, { status: 'CANCELLED', cancelReason: 'Sick' });
    await at(0, '2026-12-13', 23);
    await at(0, '2026-12-14', 0); // next week
    await db.appointment.create({
      data: {
        clinicId,
        kind: 'BREAK',
        doctorId: doctors[0].id,
        startsAt: clinicTime('2026-12-09', 13 * 60),
        endsAt: clinicTime('2026-12-09', 14 * 60),
        note: 'Lunch',
      },
    });
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('shows the clinic day by Kyiv time with breaks, without cancelled ones', async () => {
    const res = await schedule({ date: '2026-12-09' }).expect(200);
    expect(res.body).toMatchObject({ from: '2026-12-09', to: '2026-12-10' });
    expect(startTimes(res.body)).toEqual([
      '2026-12-09T07:00:00.000Z',
      '2026-12-09T08:00:00.000Z',
      '2026-12-09T11:00:00.000Z',
    ]);
    expect(res.body.appointments[0]).toMatchObject({
      patient: { fullName: 'Patient' },
      doctor: { fullName: 'Doctor 1' },
    });
    expect(res.body.appointments[2]).toMatchObject({ kind: 'BREAK', patient: null });
  });

  it('shows the Monday-to-Sunday week of any day, filtered by doctor', async () => {
    const res = await schedule({ date: '2026-12-11', view: 'week', doctorId: doctors[0].id });
    expect(res.body).toMatchObject({ from: '2026-12-07', to: '2026-12-14' });
    expect(startTimes(res.body)).toEqual([
      '2026-12-06T22:00:00.000Z',
      '2026-12-09T07:00:00.000Z',
      '2026-12-09T11:00:00.000Z',
      '2026-12-13T21:00:00.000Z',
    ]);
  });

  it('gives a doctor only the own schedule, whatever doctorId says', async () => {
    const res = await schedule(
      { date: '2026-12-09', doctorId: doctors[0].id },
      doctors[1].cookie,
    ).expect(200);
    expect(startTimes(res.body)).toEqual(['2026-12-09T08:00:00.000Z']);
  });

  it('rejects a broken query', async () => {
    for (const query of [
      {},
      { date: '2026-02-30' },
      { date: '09.12.2026' },
      { date: '2026-12-09', view: 'month' },
    ]) {
      await schedule(query).expect(400);
    }
  });
});
