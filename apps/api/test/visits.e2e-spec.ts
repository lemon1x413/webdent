import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('visits: start, no-show, save and complete', () => {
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

  it('starts neither breaks, cancelled appointments nor visits of a later day', async () => {
    const lunch = await appointment(-1000, { kind: 'BREAK', patientId: null });
    const cancelled = await appointment(-1000, { status: 'CANCELLED' });
    const later = await appointment(1000);
    await start(lunch.id).expect(400);
    await start(cancelled.id).expect(400);
    const refused = await start(later.id).expect(400);
    expect(refused.body.message).toBe('A visit can be started on its day');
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

  describe('saving and completing', () => {
    let visitId: string;
    const services: Record<'filling' | 'xray' | 'hidden', string> = {
      filling: '',
      xray: '',
      hidden: '',
    };
    const save = (body: object, cookie = doctors[0].cookie, id = visitId) =>
      http()
        .put(`/api/visits/${id}`)
        .set('Cookie', cookie)
        .send({ toothChart: {}, services: [], ...body });
    const get = (cookie = doctors[0].cookie) =>
      http().get(`/api/visits/${visitId}`).set('Cookie', cookie).expect(200);

    beforeAll(async () => {
      const db = app.get(PrismaService).forClinic(clinic.clinicId);
      const { clinicId } = clinic;
      for (const [key, price, hidden] of [
        ['filling', 1800, false],
        ['xray', 300, false],
        ['hidden', 500, true],
      ] as const) {
        services[key] = (
          await db.service.create({ data: { clinicId, name: key, price, hidden } })
        ).id;
      }
      const { id } = await appointment(-1000);
      visitId = (await start(id).expect(201)).body.id;
    });

    it('saves the chart, the diagnosis and the services with their price at that moment', async () => {
      const res = await save({
        toothChart: { 16: 'CARIES', 36: 'FILLING' },
        diagnosis: ' Caries of 16 ',
        services: [{ serviceId: services.filling, quantity: 2 }],
      }).expect(200);
      expect(res.body).toMatchObject({
        toothChart: { 16: 'CARIES', 36: 'FILLING' },
        diagnosis: 'Caries of 16',
        services: [{ name: 'filling', price: '1800', quantity: 2 }],
        total: '3600',
        appointment: { patient: { fullName: 'Patient' }, doctor: { fullName: 'Doctor 1' } },
      });

      // The price list changes during the visit: the filling keeps its price, the X-ray gets today's.
      await app
        .get(PrismaService)
        .service.updateMany({ where: { clinicId: clinic.clinicId }, data: { price: 999 } });
      await save({
        services: [
          { serviceId: services.filling, quantity: 1 },
          { serviceId: services.xray, quantity: 1 },
        ],
      }).expect(200);
      const prices = (await get()).body.services.map((s: { name: string; price: string }) => [
        s.name,
        s.price,
      ]);
      expect(prices).toEqual([
        ['filling', '1800'],
        ['xray', '999'],
      ]);
      expect((await get()).body.total).toBe('2799');
    });

    it('rejects broken charts, hidden or unknown services and repeated lines', async () => {
      await save({ toothChart: { 19: 'CARIES' } }).expect(400);
      await save({ toothChart: { 11: 'BROKEN' } }).expect(400);
      await save({ services: [{ serviceId: services.hidden, quantity: 1 }] }).expect(404);
      await save({ services: [{ serviceId: crypto.randomUUID(), quantity: 1 }] }).expect(404);
      const twice = { serviceId: services.xray, quantity: 1 };
      await save({ services: [twice, twice] }).expect(400);
      await save({ services: [{ serviceId: services.xray, quantity: 0 }] }).expect(400);
      // 2 × 99 999 999 does not fit DECIMAL(10, 2): a clear 400 instead of a database error.
      const implant = await app.get(PrismaService).service.create({
        data: { clinicId: clinic.clinicId, name: 'implant', price: 99_999_999 },
      });
      await save({ services: [{ serviceId: implant.id, quantity: 2 }] }).expect(400);
      expect((await get()).body.services).toHaveLength(2);
    });

    it('lets every doctor read the visit, but only its own doctor write it', async () => {
      await get(doctors[1].cookie);
      await get(clinic.cookie);
      await save({}, doctors[1].cookie).expect(403);
      await save({}, clinic.cookie).expect(403);
      await save({}, doctors[0].cookie, crypto.randomUUID()).expect(404);
    });

    it('completes the visit once, then keeps it read-only', async () => {
      const complete = () =>
        http().post(`/api/visits/${visitId}/complete`).set('Cookie', doctors[0].cookie);
      const invoice = () => http().get(`/api/invoices/${visitId}`).set('Cookie', clinic.cookie);
      await invoice().expect(400); // still in progress
      const res = await complete().expect(200);
      expect((await invoice().expect(200)).body).toMatchObject({
        visitId,
        patient: { fullName: 'Patient' },
        doctor: { fullName: 'Doctor 1' },
        lines: [
          { name: 'filling', price: '1800', quantity: 1, sum: '1800' },
          { name: 'xray', price: '999', quantity: 1, sum: '999' },
        ],
        total: '2799',
        paymentStatus: 'UNPAID',
      });
      await http().get(`/api/invoices/${visitId}`).set('Cookie', doctors[0].cookie).expect(403);
      expect(res.body.completedAt).not.toBeNull();
      expect(res.body.appointment.status).toBe('COMPLETED');
      expect((await complete().expect(200)).body.completedAt).toBe(res.body.completedAt);
      await save({}).expect(400);
      await cancel(res.body.appointmentId).expect(400);
    });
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
