import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, deleteClinics, mailsTo, registerClinic, tokenSentTo } from './helpers';

describe('password reset by email', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const email = `reset-${Date.now()}@test.webdent`;
  const requestReset = () =>
    request(app.getHttpServer()).post('/api/auth/password-reset').send({ email }).expect(204);
  const password = 'long-enough';

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    clinic = await registerClinic(app, 'Smile', email);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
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
    const token = await tokenSentTo(email, 'reset-password', 1);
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
    const older = await tokenSentTo(email, 'reset-password', 2);
    await requestReset();
    const newest = await tokenSentTo(email, 'reset-password', 3);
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
    const token = await tokenSentTo(email, 'reset-password', 4);
    await prisma.oneTimeToken.updateMany({
      where: { user: { email }, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await request(http)
      .post('/api/auth/password-reset/confirm')
      .send({ token, newPassword: 'other-password' })
      .expect(400);
  });

  it('rejects the link of a user removed after it was sent', async () => {
    const http = app.getHttpServer();
    // Another IP: this address already used its 5 reset requests per 15 minutes.
    await request(http)
      .post('/api/auth/password-reset')
      .set('X-Forwarded-For', '203.0.113.9')
      .send({ email })
      .expect(204);
    const token = await tokenSentTo(email, 'reset-password', 5);
    await prisma.user.update({ where: { email }, data: { deletedAt: new Date() } });
    await request(http)
      .post('/api/auth/password-reset/confirm')
      .set('X-Forwarded-For', '203.0.113.9')
      .send({ token, newPassword: 'other-password' })
      .expect(400);
    await prisma.user.update({ where: { email }, data: { deletedAt: null } });
  });
});
