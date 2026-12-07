import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

export const PASSWORD = 'long-enough';

export async function createTestApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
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
export async function registerClinic(app: INestApplication, name: string) {
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@test.webdent`;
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
