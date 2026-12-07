import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { addDays, clinicTime, weekdayOf } from '../src/common/clinic-time';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('booking: /api/appointments/slots and POST /api/appointments', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const ids = { doctor: '', admin: '', patient: '', type: '', hidden: '', visit: '' };
  let doctorCookie: string;
  let adminCookie: string;

  const today = new Date().toISOString().slice(0, 10);
  const monday = addDays(today, 8 - weekdayOf(today)); // always in the future
  const http = () => request(app.getHttpServer());
  const slots = (query: object = {}) =>
    http()
      .get('/api/appointments/slots')
      .set('Cookie', adminCookie)
      .query({ doctorId: ids.doctor, typeId: ids.type, date: monday, ...query });
  const book = (body: object = {}, cookie = adminCookie) =>
    http()
      .post('/api/appointments')
      .set('Cookie', cookie)
      .send({
        doctorId: ids.doctor,
        typeId: ids.type,
        patientId: ids.patient,
        date: monday,
        start: '09:00',
        ...body,
      });

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Booking');
    for (const role of ['DOCTOR', 'ADMIN'] as const) {
      const email = `${role}-${crypto.randomUUID()}@test.webdent`;
      const res = await http()
        .post('/api/staff')
        .set('Cookie', clinic.cookie)
        .send({ role, fullName: role, email, password: PASSWORD })
        .expect(201);
      if (role === 'DOCTOR') [ids.doctor, doctorCookie] = [res.body.id, await login(app, email)];
      else [ids.admin, adminCookie] = [res.body.id, await login(app, email)];
    }
    await http()
      .put(`/api/staff/${ids.doctor}/schedule`)
      .set('Cookie', clinic.cookie)
      .send({ days: [{ weekday: 1, start: '09:00', end: '11:00' }] })
      .expect(200);
    for (const [key, hidden] of [
      ['type', false],
      ['hidden', true],
    ] as const) {
      const res = await http()
        .post('/api/appointment-types')
        .set('Cookie', clinic.cookie)
        .send({ name: key, durationMinutes: 30 })
        .expect(201);
      ids[key] = res.body.id;
      if (hidden) {
        await http()
          .patch(`/api/appointment-types/${res.body.id}`)
          .set('Cookie', clinic.cookie)
          .send({ hidden: true })
          .expect(200);
      }
    }
    const patient = await http()
      .post('/api/patients')
      .set('Cookie', adminCookie)
      .send({ fullName: 'Patient', phone: '+380501112233' })
      .expect(201);
    ids.patient = patient.body.id;

    const { clinicId } = clinic;
    await app
      .get(PrismaService)
      .forClinic(clinicId)
      .appointment.create({
        data: {
          clinicId,
          kind: 'BREAK',
          doctorId: ids.doctor,
          startsAt: clinicTime(monday, 10 * 60 + 30),
          endsAt: clinicTime(monday, 11 * 60),
          note: 'Lunch',
        },
      });
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('offers 15-minute starts where the whole visit fits before the break', async () => {
    const res = await slots().expect(200);
    expect(res.body.slots).toEqual(['09:00', '09:15', '09:30', '09:45', '10:00']);
  });

  it('books a slot by Kyiv time and takes the duration from the type', async () => {
    const res = await book({ start: '09:30', note: ' first visit ' }).expect(201);
    ids.visit = res.body.id;
    expect(res.body).toMatchObject({
      kind: 'VISIT',
      status: 'SCHEDULED',
      startsAt: clinicTime(monday, 9 * 60 + 30).toISOString(),
      endsAt: clinicTime(monday, 10 * 60).toISOString(),
      note: 'first visit',
      patientId: ids.patient,
      typeId: ids.type,
    });
    expect((await slots().expect(200)).body.slots).toEqual(['09:00', '10:00']);
  });

  it('answers 409 with the fresh free slots when the time is taken', async () => {
    const res = await book({ start: '09:45' }).expect(409);
    expect(res.body.slots).toEqual(['09:00', '10:00']);
  });

  it('rejects starts off the grid, outside working hours or in the past', async () => {
    for (const body of [
      { start: '09:10' },
      { start: '08:45' },
      { start: '10:45' }, // would end at 11:15
      { date: addDays(monday, 1) }, // Tuesday: no working hours
      { date: addDays(monday, -7 * 52) },
      { start: '9:00' },
    ]) {
      await book(body).expect(400);
    }
  });

  it('answers 404 for a hidden type, a non-doctor and an unknown patient', async () => {
    await book({ typeId: ids.hidden }).expect(404);
    await book({ doctorId: ids.admin }).expect(404);
    await book({ patientId: crypto.randomUUID() }).expect(404);
    await slots({ typeId: ids.hidden }).expect(404);
  });

  it('blocks time with a break, which then leaves the free slots', async () => {
    const addBreak = (body: object, cookie = adminCookie) =>
      http()
        .post('/api/appointments/breaks')
        .set('Cookie', cookie)
        .send({ doctorId: ids.doctor, date: monday, note: ' Обід ', ...body });
    const res = await addBreak({ start: '09:00', end: '09:30' }).expect(201);
    expect(res.body).toMatchObject({ kind: 'BREAK', patientId: null, note: 'Обід' });
    expect((await slots().expect(200)).body.slots).toEqual(['10:00']);

    await addBreak({ start: '09:45', end: '10:15' }).expect(409);
    for (const body of [
      { start: '10:00', end: '10:00' },
      { start: '10:05', end: '10:30' },
      { start: '10:00', end: '10:30', date: addDays(monday, -7 * 52) },
    ]) {
      await addBreak(body).expect(400);
    }
    await addBreak({ start: '10:00', end: '10:30', doctorId: ids.admin }).expect(404);
    await addBreak({ start: '10:00', end: '10:30' }, doctorCookie).expect(403);
  });

  it('moves a visit to another free slot and keeps its length', async () => {
    const move = (body: object, id = ids.visit, cookie = adminCookie) =>
      http()
        .patch(`/api/appointments/${id}`)
        .set('Cookie', cookie)
        .send({ date: monday, ...body });

    const res = await move({ start: '10:00' }).expect(200);
    expect(res.body).toMatchObject({
      startsAt: clinicTime(monday, 10 * 60).toISOString(),
      endsAt: clinicTime(monday, 10 * 60 + 30).toISOString(),
    });
    expect((await slots().expect(200)).body.slots).toEqual(['09:30']);

    // The visit's own time counts as free: keeping it is a choice too.
    expect((await move({ start: '10:30' }).expect(409)).body.slots).toEqual([
      '09:30',
      '09:45',
      '10:00',
    ]);
    await move({ start: '09:40' }).expect(400);
    await move({ start: '09:30', doctorId: ids.admin }).expect(404);
    await move({ start: '09:30' }, crypto.randomUUID()).expect(404);
    await move({ start: '09:30' }, ids.visit, doctorCookie).expect(403);

    const { clinicId } = clinic;
    const cancelled = await app
      .get(PrismaService)
      .forClinic(clinicId)
      .appointment.create({
        data: {
          clinicId,
          patientId: ids.patient,
          doctorId: ids.doctor,
          status: 'CANCELLED',
          startsAt: clinicTime(monday, 9 * 60 + 30),
          endsAt: clinicTime(monday, 10 * 60),
        },
      });
    await move({ start: '09:30' }, cancelled.id).expect(400);
  });

  it('cancels with a reason, frees the slot and answers a repeat with 200', async () => {
    const cancel = (id: string, body: object = {}, cookie = adminCookie) =>
      http().post(`/api/appointments/${id}/cancel`).set('Cookie', cookie).send(body);

    await cancel(ids.visit).expect(400); // a visit needs a reason
    await cancel(ids.visit, { reason: 'Sick' }, doctorCookie).expect(403);
    const res = await cancel(ids.visit, { reason: ' Sick ' }).expect(200);
    expect(res.body).toMatchObject({ status: 'CANCELLED', cancelReason: 'Sick' });
    expect((await cancel(ids.visit, { reason: 'Again' }).expect(200)).body.cancelReason).toBe(
      'Sick',
    );
    expect((await slots().expect(200)).body.slots).toEqual(['09:30', '09:45', '10:00']);

    const db = app.get(PrismaService).forClinic(clinic.clinicId);
    const lunch = await db.appointment.findFirstOrThrow({
      where: { kind: 'BREAK', note: 'Lunch' },
    });
    await cancel(lunch.id).expect(200); // a break goes without a reason
    expect((await slots().expect(200)).body.slots).toEqual([
      '09:30',
      '09:45',
      '10:00',
      '10:15',
      '10:30',
    ]);

    const { clinicId } = clinic;
    const started = await db.appointment.create({
      data: {
        clinicId,
        patientId: ids.patient,
        doctorId: ids.doctor,
        startsAt: clinicTime(monday, 10 * 60),
        endsAt: clinicTime(monday, 10 * 60 + 30),
        visit: { create: { clinicId } },
      },
    });
    await cancel(started.id, { reason: 'Late' }).expect(400);
    await cancel(crypto.randomUUID(), { reason: 'Late' }).expect(404);
  });

  it('leaves booking to the owner and administrators', async () => {
    await book({}, doctorCookie).expect(403);
  });
});
