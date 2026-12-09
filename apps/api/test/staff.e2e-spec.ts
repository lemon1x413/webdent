import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, login, PASSWORD, registerClinic } from './helpers';

describe('/api/staff', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  let other: Awaited<ReturnType<typeof registerClinic>>;
  const unique = () => `staff-${crypto.randomUUID()}@test.webdent`;

  const add = (cookie: string, role: string, email = unique()) =>
    request(app.getHttpServer())
      .post('/api/staff')
      .set('Cookie', cookie)
      .send({ role, fullName: `New ${role}`, email, password: PASSWORD });

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Staff');
    other = await registerClinic(app, 'Other');
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId, other.clinicId);
    await app.close();
  });

  it('lets the owner add administrators and doctors, and an administrator only doctors', async () => {
    const admin = await add(clinic.cookie, 'ADMIN').expect(201);
    expect(admin.body).toMatchObject({ role: 'ADMIN', fullName: 'New ADMIN' });
    expect(admin.body.passwordHash).toBeUndefined();
    const adminCookie = await login(app, admin.body.email);

    await add(adminCookie, 'DOCTOR').expect(201);
    await add(adminCookie, 'ADMIN').expect(403);
    await add(clinic.cookie, 'OWNER').expect(400);
    await request(app.getHttpServer())
      .delete(`/api/staff/${admin.body.id}`)
      .set('Cookie', adminCookie)
      .expect(403);
  });

  it('keeps a specialization for doctors only, and clears it with an empty string', async () => {
    const send = (method: 'post' | 'patch', path: string, body: object) =>
      request(app.getHttpServer())[method](path).set('Cookie', clinic.cookie).send(body);
    const base = { fullName: 'Spec', password: PASSWORD, specialization: '  Ортодонт ' };
    const doctor = await send('post', '/api/staff', { ...base, role: 'DOCTOR', email: unique() });
    expect(doctor.body.specialization).toBe('Ортодонт');
    const admin = await send('post', '/api/staff', { ...base, role: 'ADMIN', email: unique() });
    expect(admin.body.specialization).toBeNull();

    const kept = await send('patch', `/api/staff/${doctor.body.id}`, { fullName: 'Spec 2' });
    expect(kept.body.specialization).toBe('Ортодонт');
    const cleared = await send('patch', `/api/staff/${doctor.body.id}`, { specialization: '' });
    expect(cleared.body.specialization).toBeNull();
  });

  it('keeps doctors out of staff management', async () => {
    const doctor = await add(clinic.cookie, 'DOCTOR').expect(201);
    const doctorCookie = await login(app, doctor.body.email);
    await request(app.getHttpServer()).get('/api/staff').set('Cookie', doctorCookie).expect(403);
  });

  it('lists and searches only the staff of the own clinic', async () => {
    await add(other.cookie, 'DOCTOR').expect(201);
    const res = await request(app.getHttpServer())
      .get('/api/staff?role=DOCTOR&search=new doc')
      .set('Cookie', clinic.cookie)
      .expect(200);
    expect(res.body.length).toBeGreaterThan(0);
    for (const s of res.body) expect(s).toMatchObject({ role: 'DOCTOR', fullName: 'New DOCTOR' });
    const all = await request(app.getHttpServer()).get('/api/staff').set('Cookie', other.cookie);
    expect(all.body).toHaveLength(2);
  });

  it('answers 404 for staff of another clinic', async () => {
    const doctor = await add(other.cookie, 'DOCTOR').expect(201);
    await request(app.getHttpServer())
      .patch(`/api/staff/${doctor.body.id}`)
      .set('Cookie', clinic.cookie)
      .send({ fullName: 'Hacked' })
      .expect(404);
  });

  it('signs a doctor out when the owner sets a new password', async () => {
    const doctor = await add(clinic.cookie, 'DOCTOR').expect(201);
    const doctorCookie = await login(app, doctor.body.email);
    await request(app.getHttpServer())
      .patch(`/api/staff/${doctor.body.id}`)
      .set('Cookie', clinic.cookie)
      .send({ fullName: 'Renamed', password: 'new-password' })
      .expect(200)
      .expect((res) => expect(res.body.fullName).toBe('Renamed'));
    await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', doctorCookie).expect(401);
    await login(app, doctor.body.email, 'new-password');
  });

  it('removes a doctor: signed out, hidden from the list, email free again', async () => {
    const email = unique();
    const doctor = await add(clinic.cookie, 'DOCTOR', email).expect(201);
    const doctorCookie = await login(app, email);
    await add(clinic.cookie, 'DOCTOR', email.toUpperCase()).expect(409);

    await request(app.getHttpServer())
      .delete(`/api/staff/${doctor.body.id}`)
      .set('Cookie', clinic.cookie)
      .expect(204);
    await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', doctorCookie).expect(401);
    const list = await request(app.getHttpServer()).get('/api/staff').set('Cookie', clinic.cookie);
    expect(list.body.map((s: { id: string }) => s.id)).not.toContain(doctor.body.id);
    await add(clinic.cookie, 'DOCTOR', email).expect(201);
  });

  it('keeps a doctor with a visit in progress until the visit is completed', async () => {
    const doctor = await add(clinic.cookie, 'DOCTOR').expect(201);
    const { clinicId } = clinic;
    const db = app.get(PrismaService).forClinic(clinicId);
    const patient = await db.patient.create({
      data: { clinicId, fullName: 'Patient', phone: '+380501112233' },
    });
    const appointment = await db.appointment.create({
      data: {
        clinicId,
        patientId: patient.id,
        doctorId: doctor.body.id,
        startsAt: new Date('2026-12-01T08:00Z'),
        endsAt: new Date('2026-12-01T08:30Z'),
      },
    });
    const visit = await db.visit.create({ data: { clinicId, appointmentId: appointment.id } });
    const remove = () =>
      request(app.getHttpServer())
        .delete(`/api/staff/${doctor.body.id}`)
        .set('Cookie', clinic.cookie);

    await remove().expect(409);
    await db.visit.update({ where: { id: visit.id }, data: { completedAt: new Date() } });
    await remove().expect(204);
  });

  it('keeps a doctor with upcoming appointments until they are moved or cancelled', async () => {
    const doctor = await add(clinic.cookie, 'DOCTOR').expect(201);
    const { clinicId } = clinic;
    const db = app.get(PrismaService).forClinic(clinicId);
    const patient = await db.patient.create({
      data: { clinicId, fullName: 'Patient', phone: '+380501112234' },
    });
    const startsAt = new Date(Date.now() + 24 * 60 * 60_000);
    const appointment = await db.appointment.create({
      data: {
        clinicId,
        patientId: patient.id,
        doctorId: doctor.body.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60_000),
      },
    });
    const remove = () =>
      request(app.getHttpServer())
        .delete(`/api/staff/${doctor.body.id}`)
        .set('Cookie', clinic.cookie);

    const refused = await remove().expect(409);
    expect(refused.body.message).toMatch(/upcoming appointments/);
    await db.appointment.update({ where: { id: appointment.id }, data: { status: 'CANCELLED' } });
    await remove().expect(204);
  });
});
