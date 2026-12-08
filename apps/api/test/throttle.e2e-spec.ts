import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, deleteClinics, registerClinic } from './helpers';

describe('rate limits on sign-in', () => {
  let app: INestApplication;
  let clinic: Awaited<ReturnType<typeof registerClinic>>;
  const email = `throttle-${Date.now()}@test.webdent`;
  const password = 'long-enough';
  const login = (ip: string, pwd: string, to = email) =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: to, password: pwd });

  beforeAll(async () => {
    app = await createTestApp();
    clinic = await registerClinic(app, 'Smile', email);
  });

  afterAll(async () => {
    await deleteClinics(app, clinic.clinicId);
    await app.close();
  });

  it('stops guessing one account after 5 tries but not other IPs or accounts', async () => {
    for (let i = 0; i < 5; i++) await login('203.0.113.1', 'wrong-password').expect(401);
    await login('203.0.113.1', password).expect(429);
    await login('203.0.113.1', 'wrong-password', `other-${email}`).expect(401);
    await login('203.0.113.2', password).expect(200);
  });

  it('does not count successful logins, so signing in and out often never locks anyone out', async () => {
    for (let i = 0; i < 8; i++) await login('203.0.113.4', password).expect(200);
    for (let i = 0; i < 4; i++) await login('203.0.113.4', 'wrong-password').expect(401);
    await login('203.0.113.4', password).expect(200);
    for (let i = 0; i < 5; i++) await login('203.0.113.4', 'wrong-password').expect(401);
    await login('203.0.113.4', password).expect(429);
  });

  it('limits all requests from one IP to 30 a minute', async () => {
    for (let i = 0; i < 30; i++) {
      await login('203.0.113.3', 'wrong-password', `user${i}@test.webdent`).expect(401);
    }
    await login('203.0.113.3', 'wrong-password', 'user30@test.webdent').expect(429);
  });

  it('counts password guesses of a signed-in user per account, whatever email the body carries', async () => {
    const guess = (i: number) =>
      request(app.getHttpServer())
        .post('/api/auth/password')
        .set('Cookie', clinic.cookie)
        .send({
          currentPassword: 'wrong-password',
          newPassword: 'new-password',
          email: `${i}@x.ua`,
        });
    for (let i = 0; i < 5; i++) await guess(i).expect(403);
    await guess(5).expect(429);
  });
});
