import { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { PrismaService } from '../src/prisma/prisma.service';
import { clinicUploadsDir, imagePath } from '../src/common/uploads';
import { setupApp } from '../src/setup';

export const PASSWORD = 'long-enough';

/** The app configured as in production; extra controllers let a test add routes of its own. */
export async function createTestApp(controllers: Type[] = []) {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.init();
  return app;
}

/** The `session=...` pair from a login response, ready for a Cookie header. */
export const cookieOf = (res: request.Response) => String(res.headers['set-cookie']).split(';')[0];

export async function login(app: INestApplication, email: string, password = PASSWORD) {
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password })
    .expect(200);
  return cookieOf(res);
}

/** Registers a new clinic with a unique owner email and signs the owner in. */
export async function registerClinic(
  app: INestApplication,
  name: string,
  email = `${name.toLowerCase()}-${crypto.randomUUID()}@test.webdent`,
) {
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ clinicName: name, fullName: `${name} Owner`, email, password: PASSWORD })
    .expect(201);
  return { clinicId: res.body.clinicId as string, email, cookie: await login(app, email) };
}

export async function deleteClinics(app: INestApplication, ...clinicIds: string[]) {
  await app.get(PrismaService).clinic.deleteMany({ where: { id: { in: clinicIds } } });
}

// Emails are read back from Mailpit (docker compose locally, a service container in CI).
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';

export async function mailsTo(to: string): Promise<{ ID: string }[]> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await res.json()) as { messages: { ID: string }[] }).messages;
}

/**
 * The token from the `<page>?token=` link in the latest email to `to`. Some emails are sent after
 * the response, so it waits until `count` emails have arrived.
 */
export async function tokenSentTo(to: string, page: string, count: number) {
  let mails = await mailsTo(to);
  for (let i = 0; mails.length < count && i < 50; i++) {
    await new Promise((r) => setTimeout(r, 100));
    mails = await mailsTo(to);
  }
  expect(mails).toHaveLength(count);
  const res = await fetch(`${MAILPIT}/api/v1/message/${mails[0].ID}`);
  const { Text } = (await res.json()) as { Text: string };
  return new RegExp(`${page}\\?token=([\\w-]+)`).exec(Text)![1];
}

export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

/** One row of every clinic model, linked the way real data is, plus one image file on disk. */
export async function seedClinicData(app: INestApplication, clinicId: string) {
  const db = app.get(PrismaService).forClinic(clinicId);
  const owner = await db.user.findFirstOrThrow();
  const patient = await db.patient.create({
    data: { clinicId, fullName: 'Patient', phone: '+380501112233' },
  });
  const service = await db.service.create({ data: { clinicId, name: 'Filling', price: 1800 } });
  const type = await db.appointmentType.create({
    data: { clinicId, name: 'Treatment', durationMinutes: 45 },
  });
  await db.doctorSchedule.create({
    data: { clinicId, doctorId: owner.id, weekday: 1, startMinute: 540, endMinute: 1080 },
  });
  const appointment = await db.appointment.create({
    data: {
      clinicId,
      patientId: patient.id,
      typeId: type.id,
      doctorId: owner.id,
      startsAt: new Date('2026-12-10T10:00Z'),
      endsAt: new Date('2026-12-10T10:45Z'),
    },
  });
  const visit = await db.visit.create({
    data: {
      clinicId,
      appointmentId: appointment.id,
      total: 1800,
      services: { create: { serviceId: service.id, name: 'Filling', price: 1800 } },
    },
  });
  await db.payment.create({
    data: { clinicId, visitId: visit.id, receivedById: owner.id, amount: 1800, method: 'CASH' },
  });
  const image = await db.image.create({
    data: {
      clinicId,
      patientId: patient.id,
      uploadedById: owner.id,
      mimeType: 'image/png',
      size: PNG.length,
    },
  });
  mkdirSync(clinicUploadsDir(clinicId), { recursive: true });
  writeFileSync(imagePath(clinicId, image.id), PNG);
  return { imageId: image.id };
}
