import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup';

// Emails are read back from Mailpit (docker compose locally, a service container in CI).
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';

async function mailsTo(to: string): Promise<{ ID: string }[]> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await res.json()) as { messages: { ID: string }[] }).messages;
}

/** The email is sent after the response, so wait for the expected number of emails. */
async function resetTokenSentTo(to: string, count: number) {
  let mails = await mailsTo(to);
  for (let i = 0; mails.length < count && i < 50; i++) {
    await new Promise((r) => setTimeout(r, 100));
    mails = await mailsTo(to);
  }
  expect(mails).toHaveLength(count);
  const latest = mails[0];
  const res = await fetch(`${MAILPIT}/api/v1/message/${latest.ID}`);
  const { Text } = (await res.json()) as { Text: string };
  return /reset-password\?token=([\w-]+)/.exec(Text)![1];
}

describe('password reset by email', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `reset-${Date.now()}@test.webdent`;
  const requestReset = () =>
    request(app.getHttpServer()).post('/api/auth/password-reset').send({ email }).expect(204);
  const password = 'long-enough';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ clinicName: 'Smile', fullName: 'Owner', email, password })
      .expect(201);
  });

  afterAll(async () => {
    const owner = await prisma.user.findUnique({ where: { email } });
    if (owner) await prisma.clinic.delete({ where: { id: owner.clinicId } });
    await app.close();
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    const unknown = `nobody-${email}`;
    await request(app.getHttpServer())
      .post('/api/auth/password-reset')
      .send({ email: unknown })
      .expect(204);
    expect(await mailsTo(unknown)).toHaveLength(0);
  });

  it('sets a new password through a single-use emailed link and signs out old sessions', async () => {
    const http = app.getHttpServer();
    const login = await request(http).post('/api/auth/login').send({ email, password });
    const oldCookie = String(login.headers['set-cookie']).split(';')[0];

    await requestReset();
    const token = await resetTokenSentTo(email, 1);
    const confirm = { token, newPassword: 'new-password' };

    await request(http).post('/api/auth/password-reset/confirm').send(confirm).expect(204);
    await request(http).post('/api/auth/password-reset/confirm').send(confirm).expect(400);
    await request(http).get('/api/auth/me').set('Cookie', oldCookie).expect(401);
    await request(http)
      .post('/api/auth/login')
      .send({ email, password: 'new-password' })
      .expect(200);
  });

  it('keeps only the newest link working', async () => {
    await requestReset();
    const older = await resetTokenSentTo(email, 2);
    await requestReset();
    const newest = await resetTokenSentTo(email, 3);
    const confirm = (token: string) =>
      request(app.getHttpServer())
        .post('/api/auth/password-reset/confirm')
        .send({ token, newPassword: 'newest-password' });
    await confirm(older).expect(400);
    await confirm(newest).expect(204);
  });

  it('sends at most 3 emails an hour to one address', async () => {
    await requestReset();
    await new Promise((r) => setTimeout(r, 500));
    expect(await mailsTo(email)).toHaveLength(3);
  });

  it('rejects an expired link', async () => {
    const http = app.getHttpServer();
    // Frees the hourly limit by moving the earlier tokens back in time.
    await prisma.oneTimeToken.updateMany({
      where: { user: { email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await requestReset();
    const token = await resetTokenSentTo(email, 4);
    await prisma.oneTimeToken.updateMany({
      where: { user: { email }, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await request(http)
      .post('/api/auth/password-reset/confirm')
      .send({ token, newPassword: 'other-password' })
      .expect(400);
  });
});
