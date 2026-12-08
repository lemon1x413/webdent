import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('starting visits and marking no-shows', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const doctors: { id: string; cookie: string }[] = [];
  let patientId: string;

  const http = () => request(app.getHttpServer());
  const start = (appointmentId: string, cookie = doctors[0].cookie) =>
    http().post('/api/visits').set('Cookie', cookie).send({ appointmentId });
  const noShow = (id: string, cookie = doctors[0].cookie) =>
    http().post(`/api/appointments/${id}/no-show`).set('Cookie', cookie);
  const cancel = (id: string) =>
    http()
      .post(`/api/appointments/${id}/cancel`)
      .set('Cookie', clinic.cookie)
      .send({ reason: 'Sick' });

  /** An appointment of the first doctor that starts `hoursFromNow` hours from now. */
  let hour = 0;
  const appointment = (hoursFromNow: number, extra = {}) => {
    const startsAt = new Date(Date.now() + hoursFromNow * 3_600_000 + hour++ * 3_600_000);
    return app
      .get(PrismaService)
      .forClinic(clinic.clinicId)
      .appointment.create({
        data: {
          clinicId: clinic.clinicId,
          patientId,
          doctorId: doctors[0].id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 1_800_000),
          ...extra,
        },
      });
  };

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Visits');
    for (const name of ['Doctor 1', 'Doctor 2']) {
      const email = `${crypto.randomUUID()}@test.webdent`;
      const res = await http()
        .post('/api/staff')
        .set('Cookie', clinic.cookie)
        .send({ role: 'DOCTOR', fullName: name, email, password: PASSWORD })
        .expect(201);
      doctors.push({ id: res.body.id, cookie: await login(app, email) });
    }
    const patient = await http()
      .post('/api/patients')
      .set('Cookie', clinic.cookie)
      .send({ fullName: 'Patient', phone: '+380501112233' })
      .expect(201);
    patientId = patient.body.id;
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('lets the doctor start a visit of an own appointment once', async () => {
    const { id } = await appointment(-1000);
    const first = await start(id).expect(201);
    expect(first.body).toMatchObject({ appointmentId: id, paymentStatus: 'UNPAID' });
    expect((await start(id).expect(201)).body.id).toBe(first.body.id);

    await cancel(id).expect(400);
    await noShow(id).expect(400);
  });

  it("hides other doctors' appointments and leaves visits to doctors", async () => {
    const { id } = await appointment(-1000);
    await start(id, doctors[1].cookie).expect(404);
    await noShow(id, doctors[1].cookie).expect(404);
    await start(id, clinic.cookie).expect(403);
    await start(crypto.randomUUID()).expect(404);
  });

  it('starts neither breaks nor cancelled appointments', async () => {
    const lunch = await appointment(-1000, { kind: 'BREAK', patientId: null });
    const cancelled = await appointment(-1000, { status: 'CANCELLED' });
    await start(lunch.id).expect(400);
    await start(cancelled.id).expect(400);
  });

  it('marks a no-show once the visit time has come, and not before', async () => {
    const past = await appointment(-1000);
    const res = await noShow(past.id).expect(200);
    expect(res.body.status).toBe('NO_SHOW');
    await noShow(past.id).expect(200);
    await start(past.id).expect(400);

    const future = await appointment(1000);
    await noShow(future.id).expect(400);
  });

  it('lets only one of a cancel and a start at the same moment through', async () => {
    for (let i = 0; i < 5; i++) {
      const { id } = await appointment(-1000);
      const [started, cancelled] = await Promise.all([start(id), cancel(id)]);
      // Either the visit started and the cancel was refused, or the other way round.
      expect([started.status === 201, cancelled.status === 200].filter(Boolean)).toHaveLength(1);
      const row = await app
        .get(PrismaService)
        .appointment.findUniqueOrThrow({ where: { id }, include: { visit: true } });
      expect(row.status === 'CANCELLED' && row.visit).toBeFalsy();
    }
  });
});
