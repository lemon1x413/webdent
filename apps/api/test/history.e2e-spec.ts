import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, registerClinic } from './helpers';

describe('GET /api/patients/:id/history', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const ids = { patient: '', other: '', empty: '' };

  const history = (id: string) =>
    request(app.getHttpServer()).get(`/api/patients/${id}/history`).set('Cookie', clinic.cookie);

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'History');
    const { clinicId } = clinic;
    const db = app.get(PrismaService).forClinic(clinicId);
    const doctor = await db.user.findFirstOrThrow();
    for (const key of ['patient', 'other', 'empty'] as const) {
      const phone = `+38050000000${Object.keys(ids).indexOf(key)}`;
      ids[key] = (await db.patient.create({ data: { clinicId, fullName: key, phone } })).id;
    }
    const visitOn = async (patientId: string, day: string, extra = {}) => {
      const appointment = await db.appointment.create({
        data: {
          clinicId,
          patientId,
          doctorId: doctor.id,
          startsAt: new Date(`${day}T08:00Z`),
          endsAt: new Date(`${day}T08:30Z`),
          ...extra,
        },
      });
      return db.visit.create({
        data: { clinicId, appointmentId: appointment.id, diagnosis: `Visit ${day}` },
      });
    };
    // Created out of order: the history sorts by the appointment time.
    const later = await visitOn(ids.patient, '2026-08-20');
    await visitOn(ids.patient, '2026-04-13');
    await visitOn(ids.other, '2026-05-01');
    await db.appointment.create({
      data: {
        clinicId,
        patientId: ids.patient,
        doctorId: doctor.id,
        status: 'NO_SHOW',
        startsAt: new Date('2026-06-01T08:00Z'),
        endsAt: new Date('2026-06-01T08:30Z'),
      },
    });
    await db.image.create({
      data: {
        clinicId,
        patientId: ids.patient,
        visitId: later.id,
        uploadedById: doctor.id,
        mimeType: 'image/png',
        size: 10,
        comment: 'X-ray',
      },
    });
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('lists only this patient visits from the first one, with images', async () => {
    const res = await history(ids.patient).expect(200);
    expect(res.body.map((v: { diagnosis: string }) => v.diagnosis)).toEqual([
      'Visit 2026-04-13',
      'Visit 2026-08-20',
    ]);
    expect(res.body[1].images).toEqual([expect.objectContaining({ comment: 'X-ray' })]);
    expect(res.body[0].appointment).toMatchObject({ doctor: { fullName: 'History Owner' } });
  });

  it('gives an empty list to a new patient and 404 to an unknown one', async () => {
    await history(ids.empty).expect(200, []);
    await history(crypto.randomUUID()).expect(404);
  });
});
