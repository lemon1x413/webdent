import { INestApplication } from '@nestjs/common';
import { rmSync } from 'node:fs';
import request from 'supertest';
import { clinicUploadsDir } from '../src/common/uploads';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createTestApp,
  deleteClinics,
  login,
  PASSWORD,
  PNG,
  registerClinic,
  seedClinicData,
} from './helpers';

/**
 * FR-6: one clinic never reaches another clinic's data. Clinic B's owner, who can do the most,
 * aims every route at the rows of clinic A. New routes with an :id get a line here.
 */
describe('isolation between clinics', () => {
  let app: INestApplication;
  let a: Awaited<ReturnType<typeof registerClinic>>;
  let b: Awaited<ReturnType<typeof registerClinic>>;
  const rowsOfA = {
    patient: '',
    doctor: '',
    type: '',
    owner: '',
    appointment: '',
    visit: '',
    image: '',
    service: '',
  };

  beforeAll(async () => {
    app = await createTestApp();
    a = await registerClinic(app, 'ClinicA');
    b = await registerClinic(app, 'ClinicB');
    await seedClinicData(app, a.clinicId);
    await seedClinicData(app, b.clinicId);
    const db = app.get(PrismaService).forClinic(a.clinicId);
    rowsOfA.patient = (await db.patient.findFirstOrThrow()).id;
    rowsOfA.type = (await db.appointmentType.findFirstOrThrow()).id;
    rowsOfA.owner = (await db.user.findFirstOrThrow()).id;
    rowsOfA.appointment = (await db.appointment.findFirstOrThrow()).id;
    rowsOfA.visit = (await db.visit.findFirstOrThrow()).id;
    rowsOfA.image = (await db.image.findFirstOrThrow()).id;
    rowsOfA.service = (await db.service.findFirstOrThrow()).id;
    const doctor = await request(app.getHttpServer())
      .post('/api/staff')
      .set('Cookie', a.cookie)
      .send({ role: 'DOCTOR', fullName: 'Doctor A', email: `doc-${a.email}`, password: PASSWORD })
      .expect(201);
    rowsOfA.doctor = doctor.body.id;
  });

  afterAll(async () => {
    for (const c of [a, b]) rmSync(clinicUploadsDir(c.clinicId), { recursive: true, force: true });
    await deleteClinics(app, a.clinicId, b.clinicId);
    await app.close();
  });

  it.each([
    ['GET', () => `/api/patients/${rowsOfA.patient}`],
    ['PATCH', () => `/api/patients/${rowsOfA.patient}`],
    ['PATCH', () => `/api/staff/${rowsOfA.doctor}`],
    ['DELETE', () => `/api/staff/${rowsOfA.doctor}`],
    ['GET', () => `/api/staff/${rowsOfA.doctor}/schedule`],
    ['PUT', () => `/api/staff/${rowsOfA.doctor}/schedule`],
    ['PATCH', () => `/api/appointment-types/${rowsOfA.type}`],
    ['PATCH', () => `/api/appointments/${rowsOfA.appointment}`],
    ['POST', () => `/api/appointments/${rowsOfA.appointment}/cancel`],
    ['GET', () => `/api/visits/${rowsOfA.visit}`],
    ['GET', () => `/api/invoices/${rowsOfA.visit}`],
    ['GET', () => `/api/patients/${rowsOfA.patient}/history`],
    ['GET', () => `/api/images/${rowsOfA.image}`],
    ['PATCH', () => `/api/price-list/${rowsOfA.service}`],
    ['DELETE', () => `/api/price-list/${rowsOfA.service}`],
  ])('%s %s of clinic A answers 404 to clinic B', async (method, url) => {
    const http = request(app.getHttpServer());
    const send = {
      GET: http.get,
      POST: http.post,
      PUT: http.put,
      PATCH: http.patch,
      DELETE: http.delete,
    }[method]!.bind(http);
    await send(url())
      .set('Cookie', b.cookie)
      .send({
        fullName: 'Changed by B',
        days: [],
        date: '2030-01-07',
        start: '09:00',
        reason: 'By B',
      })
      .expect(404);
  });

  it('keeps clinic A rows unchanged after those requests', async () => {
    const prisma = app.get(PrismaService);
    const patient = await prisma.patient.findUniqueOrThrow({ where: { id: rowsOfA.patient } });
    const doctor = await prisma.user.findUniqueOrThrow({ where: { id: rowsOfA.doctor } });
    expect(patient.fullName).toBe('Patient');
    expect(doctor).toMatchObject({ fullName: 'Doctor A', deletedAt: null });
  });

  it.each([
    ['/api/patients', ['Patient']],
    ['/api/staff', ['ClinicB Owner']],
    // Every clinic starts with the default types, so B's own defaults are listed too.
    ['/api/appointment-types', ['Treatment', 'Консультація', 'Лікування', 'Професійна чистка']],
    ['/api/price-list', ['Filling']],
  ])('lists from %s only rows of the own clinic', async (url, ownNames) => {
    const res = await request(app.getHttpServer()).get(url).set('Cookie', b.cookie).expect(200);
    expect(
      res.body.map((row: { fullName?: string; name?: string }) => row.fullName ?? row.name),
    ).toEqual(ownNames);
    expect(JSON.stringify(res.body)).not.toContain(a.clinicId);
  });

  it("shows no appointments of clinic A in the schedule, even with A's doctor id", async () => {
    const res = await request(app.getHttpServer())
      .get('/api/appointments')
      .query({ date: '2026-12-10', doctorId: rowsOfA.owner })
      .set('Cookie', b.cookie)
      .expect(200);
    expect(res.body.appointments).toEqual([]);
  });

  it("does not let clinic B book, block or look up slots with clinic A's rows", async () => {
    const http = request(app.getHttpServer());
    const prisma = app.get(PrismaService);
    const doctorOfB = await http
      .post('/api/staff')
      .set('Cookie', b.cookie)
      .send({ role: 'DOCTOR', fullName: 'Doctor B', email: `doc-${b.email}`, password: PASSWORD })
      .expect(201);
    const own = {
      doctorId: doctorOfB.body.id as string,
      typeId: (await prisma.forClinic(b.clinicId).appointmentType.findFirstOrThrow()).id,
      patientId: (await prisma.forClinic(b.clinicId).patient.findFirstOrThrow()).id,
      date: '2030-01-07',
      start: '09:00',
    };
    // Each time one id of the request belongs to clinic A.
    for (const foreign of [
      { doctorId: rowsOfA.doctor },
      { typeId: rowsOfA.type },
      { patientId: rowsOfA.patient },
    ]) {
      await http
        .post('/api/appointments')
        .set('Cookie', b.cookie)
        .send({ ...own, ...foreign })
        .expect(404);
    }
    await http
      .post('/api/appointments/breaks')
      .set('Cookie', b.cookie)
      .send({ ...own, doctorId: rowsOfA.doctor, end: '10:00' })
      .expect(404);
    for (const foreign of [{ doctorId: rowsOfA.doctor }, { typeId: rowsOfA.type }]) {
      await http
        .get('/api/appointments/slots')
        .query({ doctorId: own.doctorId, typeId: own.typeId, date: own.date, ...foreign })
        .set('Cookie', b.cookie)
        .expect(404);
    }
    expect(await prisma.appointment.count({ where: { clinicId: b.clinicId } })).toBe(1); // the seeded one
  });

  it('does not let a doctor of clinic B reach the appointments and visits of clinic A', async () => {
    const http = request(app.getHttpServer());
    const email = `doc2-${b.email}`;
    const doctor = await http
      .post('/api/staff')
      .set('Cookie', b.cookie)
      .send({ role: 'DOCTOR', fullName: 'Doctor B2', email, password: PASSWORD })
      .expect(201);
    const cookie = await login(app, email);
    await http
      .post('/api/visits')
      .set('Cookie', cookie)
      .send({ appointmentId: rowsOfA.appointment })
      .expect(404);
    await http
      .post(`/api/appointments/${rowsOfA.appointment}/no-show`)
      .set('Cookie', cookie)
      .expect(404);
    await http.get(`/api/visits/${rowsOfA.visit}`).set('Cookie', cookie).expect(404);
    await http
      .put(`/api/visits/${rowsOfA.visit}`)
      .set('Cookie', cookie)
      .send({ toothChart: {}, services: [] })
      .expect(404);
    await http.post(`/api/visits/${rowsOfA.visit}/complete`).set('Cookie', cookie).expect(404);
    await http
      .post(`/api/visits/${rowsOfA.visit}/images`)
      .set('Cookie', cookie)
      .attach('file', PNG, 'x.png')
      .expect(404);

    // The doctor's own visit in clinic B cannot take a service from clinic A's price list.
    const dbB = app.get(PrismaService).forClinic(b.clinicId);
    const appointment = await dbB.appointment.create({
      data: {
        clinicId: b.clinicId,
        patientId: (await dbB.patient.findFirstOrThrow()).id,
        doctorId: doctor.body.id,
        startsAt: new Date('2026-12-01T08:00Z'),
        endsAt: new Date('2026-12-01T08:30Z'),
      },
    });
    const visit = await dbB.visit.create({
      data: { clinicId: b.clinicId, appointmentId: appointment.id },
    });
    await http
      .put(`/api/visits/${visit.id}`)
      .set('Cookie', cookie)
      .send({ toothChart: {}, services: [{ serviceId: rowsOfA.service, quantity: 1 }] })
      .expect(404);
    await http
      .put(`/api/visits/${visit.id}`)
      .set('Cookie', cookie)
      .send({ toothChart: {}, services: [] })
      .expect(200);
  });

  it('shows clinic B only its own payments', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/payments')
      .set('Cookie', b.cookie)
      .expect(200);
    expect(res.body.map((p: { clinicId: string }) => p.clinicId)).toEqual([b.clinicId]);
  });

  it("does not let clinic B pay for clinic A's visit", async () => {
    await request(app.getHttpServer())
      .post('/api/payments')
      .set('Cookie', b.cookie)
      .send({ visitId: rowsOfA.visit, method: 'CASH' })
      .expect(404);
  });

  it('ignores a clinicId sent in the body', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/patients')
      .set('Cookie', b.cookie)
      .send({ fullName: 'Planted', phone: '+380507770000', clinicId: a.clinicId })
      .expect(201);
    expect(res.body.clinicId).toBe(b.clinicId);
  });
});
