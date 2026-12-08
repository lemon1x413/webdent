import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('payments, their history and unpaid visits', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const cookies = { admin: '', doctor: '' };

  const pay = (body: object, cookie = cookies.admin) =>
    request(app.getHttpServer()).post('/api/payments').set('Cookie', cookie).send(body);

  /** A visit of the doctor; completed unless told otherwise. */
  let minute = 0;
  const visit = async (completed = true) => {
    const { clinicId } = clinic;
    const db = app.get(PrismaService).forClinic(clinicId);
    const doctor = await db.user.findFirstOrThrow({ where: { role: 'DOCTOR' } });
    const patient = await db.patient.findFirstOrThrow();
    const startsAt = new Date(Date.UTC(2026, 11, 1, 8, minute++ * 30));
    const appointment = await db.appointment.create({
      data: {
        clinicId,
        patientId: patient.id,
        doctorId: doctor.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 1_800_000),
        status: completed ? 'COMPLETED' : 'SCHEDULED',
      },
    });
    return db.visit.create({
      data: {
        clinicId,
        appointmentId: appointment.id,
        total: '2799.50',
        completedAt: completed ? new Date() : null,
      },
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Payments');
    for (const role of ['ADMIN', 'DOCTOR'] as const) {
      const email = `${role}-${clinic.email}`;
      await request(app.getHttpServer())
        .post('/api/staff')
        .set('Cookie', clinic.cookie)
        .send({ role, fullName: role, email, password: PASSWORD })
        .expect(201);
      cookies[role === 'ADMIN' ? 'admin' : 'doctor'] = await login(app, email);
    }
    await request(app.getHttpServer())
      .post('/api/patients')
      .set('Cookie', clinic.cookie)
      .send({ fullName: 'Patient', phone: '+380501112233' })
      .expect(201);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('records the visit total, whatever amount the client sends, and marks the visit paid', async () => {
    const { id } = await visit();
    const res = await pay({ visitId: id, method: 'CASH', amount: 1 }).expect(201);
    expect(res.body).toMatchObject({ visitId: id, amount: '2799.5', method: 'CASH' });
    const invoice = await request(app.getHttpServer())
      .get(`/api/invoices/${id}`)
      .set('Cookie', cookies.admin)
      .expect(200);
    expect(invoice.body.paymentStatus).toBe('PAID');
    await pay({ visitId: id, method: 'CARD' }).expect(409);
  });

  it('takes one payment when several arrive at once', async () => {
    const { id } = await visit();
    const codes = (
      await Promise.all(Array.from({ length: 5 }, () => pay({ visitId: id, method: 'CARD' })))
    )
      .map((r) => r.status)
      .sort();
    expect(codes).toEqual([201, 409, 409, 409, 409]);
    expect(await app.get(PrismaService).payment.count({ where: { visitId: id } })).toBe(1);
  });

  it('refuses visits in progress, unknown visits, other methods and doctors', async () => {
    const open = await visit(false);
    await pay({ visitId: open.id, method: 'CASH' }).expect(400);
    await pay({ visitId: crypto.randomUUID(), method: 'CASH' }).expect(404);
    const done = await visit();
    await pay({ visitId: done.id, method: 'CRYPTO' }).expect(400);
    await pay({ visitId: done.id, method: 'CASH' }, cookies.doctor).expect(403);
    const { paymentStatus } = await app
      .get(PrismaService)
      .visit.findUniqueOrThrow({ where: { id: open.id } });
    expect(paymentStatus).toBe('UNPAID');
  });

  it('lists completed unpaid visits, oldest first', async () => {
    const waiting = await visit();
    const res = await request(app.getHttpServer())
      .get('/api/invoices')
      .set('Cookie', cookies.admin)
      .expect(200);
    const ids = res.body.map((v: { id: string }) => v.id);
    expect(ids).toContain(waiting.id);
    expect(res.body.at(-1)).toMatchObject({
      id: waiting.id,
      total: '2799.5',
      appointment: { patient: { fullName: 'Patient' }, doctor: { fullName: 'DOCTOR' } },
    });
    // Paid visits and visits in progress are not waiting for payment.
    const all = await app.get(PrismaService).visit.findMany({
      where: { clinicId: clinic.clinicId, OR: [{ paymentStatus: 'PAID' }, { completedAt: null }] },
    });
    expect(all.length).toBeGreaterThan(0);
    for (const v of all) expect(ids).not.toContain(v.id);
  });

  it('shows the payments of a period with the patient and who took the money', async () => {
    const history = (query: object = {}, cookie = cookies.admin) =>
      request(app.getHttpServer()).get('/api/payments').query(query).set('Cookie', cookie);

    const recent = await history().expect(200);
    expect(recent.body).toHaveLength(2);
    expect(recent.body[0]).toMatchObject({
      receivedBy: { fullName: 'ADMIN' },
      visit: { appointment: { patient: { fullName: 'Patient' } } },
    });
    await history({ from: '2020-01-01', to: '2020-01-31' }).expect(200, []);
    await history({ from: '2026-12-10', to: '2026-12-01' }).expect(400);
    await history({ from: '2026-02-30' }).expect(400);
    await history({}, cookies.doctor).expect(403);
  });
});
