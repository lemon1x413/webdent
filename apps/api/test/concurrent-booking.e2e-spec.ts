import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { addDays, weekdayOf } from '../src/common/clinic-time';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, PASSWORD, registerClinic } from './helpers';

/** NFR: no double booking even when administrators press "Book" at the same moment. */
describe('concurrent bookings of the same doctor time', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const ids = { doctor: '', type: '', patients: [] as string[] };

  const today = new Date().toISOString().slice(0, 10);
  const monday = addDays(today, 8 - weekdayOf(today));
  const http = () => request(app.getHttpServer());

  /** Sends all bookings at once and returns their status codes, sorted. */
  const bookAll = async (date: string, starts: string[]) => {
    const responses = await Promise.all(
      starts.map((start, i) =>
        http().post('/api/appointments').set('Cookie', clinic.cookie).send({
          doctorId: ids.doctor,
          typeId: ids.type,
          patientId: ids.patients[i],
          date,
          start,
        }),
      ),
    );
    return responses.map((r) => r.status).sort();
  };

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Concurrent');
    const doctor = await http()
      .post('/api/staff')
      .set('Cookie', clinic.cookie)
      .send({
        role: 'DOCTOR',
        fullName: 'Doctor',
        email: `doc-${clinic.email}`,
        password: PASSWORD,
      })
      .expect(201);
    ids.doctor = doctor.body.id;
    await http()
      .put(`/api/staff/${ids.doctor}/schedule`)
      .set('Cookie', clinic.cookie)
      .send({ days: [1, 2].map((weekday) => ({ weekday, start: '09:00', end: '18:00' })) })
      .expect(200);
    const type = await http()
      .post('/api/appointment-types')
      .set('Cookie', clinic.cookie)
      .send({ name: 'Treatment', durationMinutes: 60 })
      .expect(201);
    ids.type = type.body.id;
    for (let i = 0; i < 10; i++) {
      const patient = await http()
        .post('/api/patients')
        .set('Cookie', clinic.cookie)
        .send({ fullName: `Patient ${i}`, phone: `+38050100000${i}` })
        .expect(201);
      ids.patients.push(patient.body.id);
    }
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  const visitsOn = (date: string) =>
    http()
      .get('/api/appointments')
      .query({ date, doctorId: ids.doctor })
      .set('Cookie', clinic.cookie)
      .expect(200)
      .then((res) => res.body.appointments as unknown[]);

  it('lets exactly one of ten bookings of the same slot through', async () => {
    const codes = await bookAll(monday, Array(10).fill('10:00'));
    expect(codes).toEqual([201, ...Array(9).fill(409)]);
    expect(await visitsOn(monday)).toHaveLength(1);
  });

  it('lets one of the overlapping starts through, not two', async () => {
    const tuesday = addDays(monday, 1);
    const codes = await bookAll(tuesday, ['10:00', '10:15', '10:30', '10:45']);
    expect(codes).toEqual([201, 409, 409, 409]);
    expect(await visitsOn(tuesday)).toHaveLength(1);
  });

  it('keeps no overlapping rows in the database', async () => {
    const rows = await app
      .get(PrismaService)
      .forClinic(clinic.clinicId)
      .appointment.findMany({ where: { doctorId: ids.doctor }, orderBy: { startsAt: 'asc' } });
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].startsAt >= rows[i - 1].endsAt).toBe(true);
    }
  });
});
